// As duas saídas para não depender de SMTP, cada uma num arquivo próprio.
//
// A configuração é lida uma vez, na importação do config/env.js. Como cada
// arquivo de teste roda em processo separado (pool: 'forks'), definir
// process.env AQUI, antes de qualquer import, é o que permite testar um modo
// diferente do resto da suíte — sem mexer no objeto `env`, que é congelado.
process.env.AUTH_SOMENTE_GOOGLE = 'true';
process.env.GOOGLE_CLIENT_ID = 'client-id-de-teste.apps.googleusercontent.com';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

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
const { TODOS_OS_MODELS } = await import('../src/models/index.js');
const { User } = await import('../src/models/User.js');
const { mensagensDeTeste } = await import('../src/services/mailService.js');

const API = (rota) => `${PREFIXO_API}${rota}`;
const CREDENCIAL = 'x'.repeat(40);

function mockarGoogle(email, nome = 'Pessoa Google') {
  verifyIdToken.mockResolvedValue({
    getPayload: () => ({
      sub: `sub-${email}`,
      email,
      email_verified: true,
      name: nome,
      iss: 'https://accounts.google.com'
    })
  });
}

describe('modo só-Google (AUTH_SOMENTE_GOOGLE=true)', () => {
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

  describe('rotas de conta local saem do ar', () => {
    const bloqueadas = [
      ['/auth/register', { nome: 'Fulana', email: 'f@exemplo.com', senha: 'senhaboa123', aceiteTermos: true }],
      ['/auth/login', { email: 'f@exemplo.com', senha: 'senhaboa123' }],
      ['/auth/forgot-password', { email: 'f@exemplo.com' }],
      ['/auth/reset-password', { token: 'x'.repeat(20), senha: 'senhaboa123' }],
      ['/auth/verify-email', { token: 'x'.repeat(20) }],
      ['/auth/resend-verification', { email: 'f@exemplo.com' }]
    ];

    for (const [rota, corpo] of bloqueadas) {
      it(`${rota} recusa com mensagem que aponta o caminho certo`, async () => {
        const res = await request(app).post(API(rota)).send(corpo);

        expect(res.status).toBe(403);
        expect(res.body.erro.codigo).toBe('SOMENTE_GOOGLE');
        expect(res.body.erro.mensagem).toContain('Google');
      });
    }
  });

  describe('o login com Google segue inteiro', () => {
    it('cria a conta já verificada e pronta para publicar', async () => {
      mockarGoogle('nova@gmail.com');

      const res = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL });

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.emailVerificado).toBe(true);
      expect(res.body.dados.usuario.permissoes.podePublicar).toBe(true);
      expect(res.body.dados.usuario.temSenha).toBe(false);
      // Nenhum e-mail precisou ser enviado.
      expect(mensagensDeTeste).toHaveLength(0);
    });

    it('a mesma pessoa entrando de novo cai na mesma conta', async () => {
      mockarGoogle('mesma@gmail.com');

      const primeira = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL });
      const segunda = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL });

      expect(primeira.body.dados.usuario.id).toBe(segunda.body.dados.usuario.id);
      expect(await User.countDocuments()).toBe(1);
    });

    it('a sessão renova normalmente', async () => {
      mockarGoogle('sessao@gmail.com');
      const entrada = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL });
      const cookie = entrada.headers['set-cookie'].find((c) => c.startsWith('av_refresh='));

      const renovada = await request(app).post(API('/auth/refresh')).set('Cookie', cookie);

      expect(renovada.status).toBe(200);
      expect(renovada.body.dados.accessToken).toBeTypeOf('string');
    });

    it('publica sem passar por verificação nenhuma', async () => {
      mockarGoogle('publica@gmail.com');
      const entrada = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL });

      const res = await request(app)
        .post(API('/themes/import'))
        .set('Authorization', `Bearer ${entrada.body.dados.accessToken}`)
        .send({
          titulo: 'Tema Só Google',
          categoria: 'Cyberpunk',
          config: {
            customColors: {
              primary: '#00ff41', secondary: '#008f11', background: '#000803', surface: '#02160a',
              card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px'
            },
            video: { id: 'matrix-rain' },
            hud: { style: 'cyber' }
          }
        });

      expect(res.status).toBe(201);
      expect(res.body.dados.status).toBe('publicado');
    });

    it('não deixa desvincular o Google — a conta ficaria sem acesso', async () => {
      mockarGoogle('unico@gmail.com');
      const entrada = await request(app).post(API('/auth/google')).send({ credential: CREDENCIAL });

      const res = await request(app)
        .delete(API('/auth/google/unlink'))
        .set('Authorization', `Bearer ${entrada.body.dados.accessToken}`);

      expect(res.status).toBe(409);
      expect(res.body.erro.codigo).toBe('SEM_OUTRO_METODO_DE_ACESSO');
    });
  });

  describe('/publico avisa o painel qual modo está ativo', () => {
    it('devolve o modo e o client ID', async () => {
      const res = await request(app).get(API('/publico'));

      expect(res.status).toBe(200);
      expect(res.body.dados.authSomenteGoogle).toBe(true);
      expect(res.body.dados.googleClientId).toContain('apps.googleusercontent.com');
    });
  });
});
