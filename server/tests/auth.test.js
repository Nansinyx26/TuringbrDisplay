import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

// O mock precisa vir antes do import do app: o googleService instancia o
// OAuth2Client no primeiro uso.
const verifyIdToken = vi.fn();
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken(...args) {
      return verifyIdToken(...args);
    }
  }
}));

const { default: app, PREFIXO_API } = await import('../src/app.js');
const { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } = await import('./helpers/db.js');
const { User } = await import('../src/models/User.js');
const { RefreshToken } = await import('../src/models/RefreshToken.js');
const { TODOS_OS_MODELS } = await import('../src/models/index.js');
const { mensagensDeTeste } = await import('../src/services/mailService.js');

const API = (rota) => `${PREFIXO_API}${rota}`;

// Devolve um ID token do Google já verificado, como a biblioteca faria.
function mockarGoogle({ email, sub = 'google-sub-1', emailVerificado = true, nome = 'Pessoa Google' }) {
  verifyIdToken.mockResolvedValue({
    getPayload: () => ({
      sub,
      email,
      email_verified: emailVerificado,
      name: nome,
      picture: 'https://exemplo.com/avatar.png',
      iss: 'https://accounts.google.com'
    })
  });
}

const CREDENCIAL_FAKE = 'x'.repeat(40);

async function registrar(extra = {}) {
  return request(app)
    .post(API('/auth/register'))
    .send({
      nome: 'Fulana de Teste',
      email: 'fulana@exemplo.com',
      senha: 'senhaboa123',
      aceiteTermos: true,
      ...extra
    });
}

// O token só existe dentro do e-mail; o banco guarda o hash.
function tokenDoUltimoEmail() {
  const ultima = mensagensDeTeste.at(-1);
  return /token=([\w-]+)/.exec(ultima?.texto ?? '')?.[1] ?? null;
}

describe('autenticação', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
    mensagensDeTeste.length = 0;
    verifyIdToken.mockReset();
  });

  describe('cadastro local', () => {
    it('cria a conta, devolve sessão e manda o e-mail de verificação', async () => {
      const res = await registrar();

      expect(res.status).toBe(201);
      expect(res.body.dados.usuario.handle).toMatch(/^[a-z0-9_]{3,20}$/);
      expect(res.body.dados.usuario.emailVerificado).toBe(false);
      expect(res.body.dados.accessToken).toBeTypeOf('string');
      expect(mensagensDeTeste).toHaveLength(1);
      expect(mensagensDeTeste[0].assunto).toContain('Confirme seu e-mail');
    });

    it('não devolve senhaHash em lugar nenhum da resposta', async () => {
      const res = await registrar();
      expect(JSON.stringify(res.body)).not.toContain('senhaHash');
      expect(JSON.stringify(res.body)).not.toContain('argon2');
    });

    it('entrega o refresh token só no cookie httpOnly (transporte padrão)', async () => {
      const res = await registrar();
      const cookie = res.headers['set-cookie']?.find((c) => c.startsWith('av_refresh='));

      expect(cookie).toBeDefined();
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Path=/api/v1/auth');
      expect(res.body.dados.refreshToken).toBeUndefined();
    });

    it('recusa e-mail já cadastrado', async () => {
      await registrar();
      const res = await registrar();

      expect(res.status).toBe(409);
      expect(res.body.erro.codigo).toBe('EMAIL_JA_CADASTRADO');
    });

    it('recusa senha sem número e sem os 8 caracteres', async () => {
      const semNumero = await registrar({ senha: 'senhasemnumero' });
      expect(semNumero.status).toBe(422);
      expect(semNumero.body.erro.detalhes[0].mensagem).toContain('número');

      const curta = await registrar({ email: 'outra@exemplo.com', senha: 'ab1' });
      expect(curta.status).toBe(422);
    });

    it('exige aceite dos termos', async () => {
      const res = await registrar({ aceiteTermos: false });
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('termos de uso');
    });

    it('gera handle único quando dois nomes iguais se cadastram', async () => {
      await registrar();
      await registrar({ email: 'outra@exemplo.com' });

      const handles = (await User.find().select('handle').lean()).map((u) => u.handle);
      expect(new Set(handles).size).toBe(2);
    });
  });

  describe('verificação de e-mail', () => {
    it('percorre registro → verificação → pode publicar', async () => {
      await registrar();
      const token = tokenDoUltimoEmail();
      expect(token).toBeTruthy();

      const res = await request(app).post(API('/auth/verify-email')).send({ token });

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.emailVerificado).toBe(true);
      expect(res.body.dados.usuario.permissoes.podePublicar).toBe(true);
    });

    it('recusa o mesmo token na segunda vez', async () => {
      await registrar();
      const token = tokenDoUltimoEmail();
      await request(app).post(API('/auth/verify-email')).send({ token });

      const res = await request(app).post(API('/auth/verify-email')).send({ token });
      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('TOKEN_VERIFICACAO_INVALIDO');
    });

    it('não revela se o e-mail existe ao reenviar', async () => {
      const res = await request(app)
        .post(API('/auth/resend-verification'))
        .send({ email: 'ninguem@exemplo.com' });

      expect(res.status).toBe(200);
      expect(res.body.dados.mensagem).toContain('Se houver uma conta');
    });
  });

  describe('login local', () => {
    beforeEach(async () => {
      await registrar();
    });

    it('entra com a senha correta', async () => {
      const res = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'senhaboa123' });

      expect(res.status).toBe(200);
      expect(res.body.dados.accessToken).toBeTypeOf('string');
    });

    it('dá a mesma resposta para senha errada e conta inexistente', async () => {
      const senhaErrada = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'errada123' });
      const inexistente = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'ninguem@exemplo.com', senha: 'errada123' });

      expect(senhaErrada.status).toBe(401);
      expect(inexistente.status).toBe(401);
      expect(senhaErrada.body.erro.codigo).toBe(inexistente.body.erro.codigo);
      expect(senhaErrada.body.erro.mensagem).toBe(inexistente.body.erro.mensagem);
    });

    it('bloqueia progressivamente depois de 5 falhas', async () => {
      const errar = () =>
        request(app).post(API('/auth/login')).send({ email: 'fulana@exemplo.com', senha: 'errada123' });

      for (let i = 0; i < 5; i += 1) {
        expect((await errar()).status).toBe(401);
      }
      const sexta = await errar();
      expect(sexta.status).toBe(401);

      // A partir daqui a conta está bloqueada: nem a senha certa entra.
      const comSenhaCerta = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'senhaboa123' });

      expect(comSenhaCerta.status).toBe(429);
      expect(comSenhaCerta.body.erro.codigo).toBe('LOGIN_BLOQUEADO');
    });

    it('zera o contador de falhas depois de um login bem-sucedido', async () => {
      await request(app).post(API('/auth/login')).send({ email: 'fulana@exemplo.com', senha: 'errada123' });
      await request(app).post(API('/auth/login')).send({ email: 'fulana@exemplo.com', senha: 'senhaboa123' });

      const u = await User.findOne({ email: 'fulana@exemplo.com' }).select('+seguranca.falhasLogin');
      expect(u.seguranca.falhasLogin).toBe(0);
    });
  });

  describe('login com Google', () => {
    it('cria conta nova já verificada', async () => {
      mockarGoogle({ email: 'nova@gmail.com' });

      const res = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.emailVerificado).toBe(true);
      expect(res.body.dados.usuario.provedores).toEqual(['google']);
      expect(res.body.dados.usuario.temSenha).toBe(false);
    });

    it('VINCULA à conta local existente quando o e-mail é o mesmo', async () => {
      await registrar();
      mockarGoogle({ email: 'fulana@exemplo.com' });

      const res = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.provedores.sort()).toEqual(['google', 'local']);
      // Continua sendo a MESMA conta, não uma segunda.
      expect(await User.countDocuments()).toBe(1);
      // E o e-mail passa a valer como verificado pelo Google.
      expect(res.body.dados.usuario.emailVerificado).toBe(true);
    });

    it('depois de vincular, a pessoa entra pelos dois caminhos', async () => {
      await registrar();
      mockarGoogle({ email: 'fulana@exemplo.com' });
      await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      const porSenha = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'senhaboa123' });
      const porGoogle = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      expect(porSenha.status).toBe(200);
      expect(porGoogle.status).toBe(200);
      expect(porSenha.body.dados.usuario.id).toBe(porGoogle.body.dados.usuario.id);
    });

    it('recusa vincular quando o Google não confirmou o e-mail', async () => {
      await registrar();
      mockarGoogle({ email: 'fulana@exemplo.com', emailVerificado: false });

      const res = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      expect(res.status).toBe(409);
      expect(res.body.erro.codigo).toBe('GOOGLE_EMAIL_NAO_VERIFICADO');
    });

    it('recusa ID token que a biblioteca não valida', async () => {
      verifyIdToken.mockRejectedValue(new Error('assinatura inválida'));

      const res = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      expect(res.status).toBe(401);
      expect(res.body.erro.codigo).toBe('GOOGLE_TOKEN_INVALIDO');
    });

    it('não deixa desvincular o Google sem ter senha', async () => {
      mockarGoogle({ email: 'sogoogle@gmail.com' });
      const entrada = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });

      const res = await request(app)
        .delete(API('/auth/google/unlink'))
        .set('Authorization', `Bearer ${entrada.body.dados.accessToken}`);

      expect(res.status).toBe(409);
      expect(res.body.erro.codigo).toBe('SEM_OUTRO_METODO_DE_ACESSO');
    });

    it('deixa desvincular depois de definir uma senha', async () => {
      mockarGoogle({ email: 'sogoogle@gmail.com' });
      const entrada = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL_FAKE });
      const auth = `Bearer ${entrada.body.dados.accessToken}`;

      const comSenha = await request(app)
        .post(API('/auth/set-password'))
        .set('Authorization', auth)
        .send({ senha: 'novasenha123' });
      expect(comSenha.status).toBe(200);

      const res = await request(app).delete(API('/auth/google/unlink')).set('Authorization', auth);
      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.provedores).toEqual(['local']);
    });
  });

  describe('sessão e refresh', () => {
    async function sessao() {
      const res = await registrar();
      const cookie = res.headers['set-cookie'].find((c) => c.startsWith('av_refresh='));
      return { cookie, access: res.body.dados.accessToken };
    }

    it('renova o access token e ROTACIONA o refresh', async () => {
      const { cookie } = await sessao();

      const res = await request(app).post(API('/auth/refresh')).set('Cookie', cookie);
      const novoCookie = res.headers['set-cookie'].find((c) => c.startsWith('av_refresh='));

      expect(res.status).toBe(200);
      expect(res.body.dados.accessToken).toBeTypeOf('string');
      expect(novoCookie).not.toBe(cookie);
      expect(await RefreshToken.countDocuments({ revogadoEm: null })).toBe(1);
    });

    it('revoga a FAMÍLIA inteira quando um refresh já usado reaparece', async () => {
      const { cookie } = await sessao();
      await request(app).post(API('/auth/refresh')).set('Cookie', cookie);

      // Reapresentar o antigo é sinal de roubo.
      const reuso = await request(app).post(API('/auth/refresh')).set('Cookie', cookie);

      expect(reuso.status).toBe(401);
      expect(reuso.body.erro.codigo).toBe('SESSAO_COMPROMETIDA');
      expect(await RefreshToken.countDocuments({ revogadoEm: null })).toBe(0);
    });

    it('logout revoga o refresh atual', async () => {
      const { cookie } = await sessao();

      await request(app).post(API('/auth/logout')).set('Cookie', cookie);
      const res = await request(app).post(API('/auth/refresh')).set('Cookie', cookie);

      expect(res.status).toBe(401);
    });

    it('logout-all derruba todas as sessões', async () => {
      const a = await sessao();
      const b = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'senhaboa123' });
      const cookieB = b.headers['set-cookie'].find((c) => c.startsWith('av_refresh='));

      await request(app).post(API('/auth/logout-all')).set('Authorization', `Bearer ${a.access}`);

      expect((await request(app).post(API('/auth/refresh')).set('Cookie', a.cookie)).status).toBe(401);
      expect((await request(app).post(API('/auth/refresh')).set('Cookie', cookieB)).status).toBe(401);
    });

    it('GET /auth/me exige token e devolve as permissões', async () => {
      const { access } = await sessao();

      expect((await request(app).get(API('/auth/me'))).status).toBe(401);

      const res = await request(app).get(API('/auth/me')).set('Authorization', `Bearer ${access}`);
      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.permissoes).toEqual({ podePublicar: false, podeModerar: false });
    });

    it('recusa token assinado com outro segredo', async () => {
      const jwt = (await import('jsonwebtoken')).default;
      const forjado = jwt.sign({ sub: '507f1f77bcf86cd799439011', papel: 'admin' }, 'segredo-errado');

      const res = await request(app).get(API('/auth/me')).set('Authorization', `Bearer ${forjado}`);

      expect(res.status).toBe(401);
      expect(res.body.erro.codigo).toBe('TOKEN_INVALIDO');
    });
  });

  describe('recuperação de senha', () => {
    it('redefine a senha e invalida as sessões antigas', async () => {
      const registro = await registrar();
      const cookieAntigo = registro.headers['set-cookie'].find((c) => c.startsWith('av_refresh='));

      await request(app).post(API('/auth/forgot-password')).send({ email: 'fulana@exemplo.com' });
      const token = tokenDoUltimoEmail();

      const res = await request(app)
        .post(API('/auth/reset-password'))
        .send({ token, senha: 'outrasenha456' });
      expect(res.status).toBe(200);

      // Sessão antiga morre.
      expect((await request(app).post(API('/auth/refresh')).set('Cookie', cookieAntigo)).status).toBe(401);

      // Senha nova entra, a antiga não.
      const nova = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'outrasenha456' });
      const antiga = await request(app)
        .post(API('/auth/login'))
        .send({ email: 'fulana@exemplo.com', senha: 'senhaboa123' });

      expect(nova.status).toBe(200);
      expect(antiga.status).toBe(401);
    });

    it('o token de reset só funciona uma vez', async () => {
      await registrar();
      await request(app).post(API('/auth/forgot-password')).send({ email: 'fulana@exemplo.com' });
      const token = tokenDoUltimoEmail();

      await request(app).post(API('/auth/reset-password')).send({ token, senha: 'outrasenha456' });
      const segunda = await request(app)
        .post(API('/auth/reset-password'))
        .send({ token, senha: 'terceira789' });

      expect(segunda.status).toBe(422);
      expect(segunda.body.erro.codigo).toBe('TOKEN_RESET_INVALIDO');
    });

    it('não revela se o e-mail existe', async () => {
      const res = await request(app)
        .post(API('/auth/forgot-password'))
        .send({ email: 'ninguem@exemplo.com' });

      expect(res.status).toBe(200);
      expect(mensagensDeTeste).toHaveLength(0);
    });
  });
});
