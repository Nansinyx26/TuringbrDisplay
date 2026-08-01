import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } from './helpers/db.js';
import { User } from '../src/models/User.js';
import { Theme } from '../src/models/Theme.js';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { TODOS_OS_MODELS } from '../src/models/index.js';
import { LAYOUT_PADRAO, POSICOES_PADRAO } from '../src/constants/dominio.js';
import { gerarSlug } from '../src/utils/slug.js';

const API = (rota) => `${PREFIXO_API}${rota}`;

// Config real do painel: é isto que o PUT /users/me/preferencias recebe no
// lugar do syncToDatabase() simulado.
const CONFIG_DO_PAINEL = {
  theme: 'matrix',
  customColors: {
    primary: '#00ff41',
    secondary: '#008f11',
    background: '#000803',
    surface: '#02160a',
    card: '#04220f',
    text: '#c8ffd8',
    border: '#00b52e',
    radius: '10px'
  },
  video: { id: 'matrix-rain', opacity: 0.85, blur: 0, fit: 'cover' },
  hud: { style: 'cyber', layout: LAYOUT_PADRAO, autoSync: true, art: null },
  accessibility: { reducedMotion: false, highContrast: false, lowHardwareMode: false },
  favorites: ['cyber-city', 'matrix-rain'],
  history: []
};

async function novaConta(email = 'fulana@exemplo.com', nome = 'Fulana de Teste') {
  const res = await request(app)
    .post(API('/auth/register'))
    .send({ nome, email, senha: 'senhaboa123', aceiteTermos: true });

  return {
    id: res.body.dados.usuario.id,
    handle: res.body.dados.usuario.handle,
    auth: `Bearer ${res.body.dados.accessToken}`,
    cookie: res.headers['set-cookie'].find((c) => c.startsWith('av_refresh='))
  };
}

function temaDe(autorId, titulo = 'Tema de Teste') {
  return {
    autorId,
    titulo,
    slug: gerarSlug(titulo),
    categoria: 'Cyberpunk',
    status: 'publicado',
    publicadoEm: new Date(),
    manifest: {
      customColors: CONFIG_DO_PAINEL.customColors,
      hud: { style: 'cyber', layout: { ...LAYOUT_PADRAO }, posicoes: { ...POSICOES_PADRAO } }
    },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' }
  };
}

describe('usuários', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
  });

  describe('perfil', () => {
    it('atualiza nome, bio e handle', async () => {
      const eu = await novaConta();

      const res = await request(app)
        .patch(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ nome: 'Fulana Silva', bio: 'Faço HUDs para a Turzx.', handle: 'fulana_hud' });

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.handle).toBe('fulana_hud');
      expect(res.body.dados.usuario.bio).toBe('Faço HUDs para a Turzx.');
    });

    it('recusa handle já usado por outra pessoa', async () => {
      const a = await novaConta('a@exemplo.com', 'Pessoa A');
      const b = await novaConta('b@exemplo.com', 'Pessoa B');

      const res = await request(app)
        .patch(API('/users/me'))
        .set('Authorization', b.auth)
        .send({ handle: a.handle });

      expect(res.status).toBe(409);
      expect(res.body.erro.codigo).toBe('HANDLE_EM_USO');
    });

    it('recusa handle com caractere inválido', async () => {
      const eu = await novaConta();

      const res = await request(app)
        .patch(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ handle: 'Fulana Silva!' });

      expect(res.status).toBe(422);
    });

    it('mostra o perfil público sem expor e-mail', async () => {
      const eu = await novaConta();
      await Theme.create(temaDe(eu.id));

      const res = await request(app).get(API(`/users/${eu.handle}`));

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario).not.toHaveProperty('email');
      expect(res.body.dados.temas).toHaveLength(1);
      // O card não carrega o manifest inteiro (limite de saída do M0).
      expect(res.body.dados.temas[0].manifest?.hud?.layout).toBeUndefined();
    });

    it('devolve 404 para perfil inexistente', async () => {
      const res = await request(app).get(API('/users/ninguem_aqui'));
      expect(res.status).toBe(404);
      expect(res.body.erro.codigo).toBe('PERFIL_NAO_ENCONTRADO');
    });
  });

  describe('preferências (o antigo syncToDatabase simulado)', () => {
    it('grava e devolve a config do painel inteira', async () => {
      const eu = await novaConta();

      const gravou = await request(app)
        .put(API('/users/me/preferencias'))
        .set('Authorization', eu.auth)
        .send({ preferencias: CONFIG_DO_PAINEL });
      expect(gravou.status).toBe(200);

      const leu = await request(app).get(API('/users/me/preferencias')).set('Authorization', eu.auth);

      expect(leu.status).toBe(200);
      expect(leu.body.dados.preferencias).toEqual(CONFIG_DO_PAINEL);
      // Os 50 widgets sobrevivem à ida e volta.
      expect(Object.keys(leu.body.dados.preferencias.hud.layout)).toHaveLength(50);
    });

    it('exige login', async () => {
      const res = await request(app)
        .put(API('/users/me/preferencias'))
        .send({ preferencias: CONFIG_DO_PAINEL });

      expect(res.status).toBe(401);
      expect(res.body.erro.codigo).toBe('NAO_AUTENTICADO');
    });

    it('devolve null para quem nunca sincronizou', async () => {
      const eu = await novaConta();
      const res = await request(app).get(API('/users/me/preferencias')).set('Authorization', eu.auth);

      expect(res.status).toBe(200);
      expect(res.body.dados.preferencias).toBeNull();
    });
  });

  describe('LGPD', () => {
    it('exporta os dados sem nenhum material de autenticação', async () => {
      const eu = await novaConta();
      await request(app)
        .put(API('/users/me/preferencias'))
        .set('Authorization', eu.auth)
        .send({ preferencias: CONFIG_DO_PAINEL });
      await Theme.create(temaDe(eu.id));

      const res = await request(app).get(API('/users/me/export')).set('Authorization', eu.auth);
      const texto = JSON.stringify(res.body);

      expect(res.status).toBe(200);
      expect(res.body.dados.usuario.email).toBe('fulana@exemplo.com');
      expect(res.body.dados.temas).toHaveLength(1);
      expect(texto).not.toContain('senhaHash');
      expect(texto).not.toContain('tokenHash');
      expect(texto).not.toContain('argon2');
    });

    it('recusa excluir a conta sem reautenticação', async () => {
      const eu = await novaConta();

      const res = await request(app)
        .delete(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ confirmacao: 'EXCLUIR', temas: 'remover' });

      expect(res.status).toBe(401);
      expect(res.body.erro.codigo).toBe('REAUTENTICACAO_NECESSARIA');
    });

    it('recusa excluir sem digitar a confirmação', async () => {
      const eu = await novaConta();

      const res = await request(app)
        .delete(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ senha: 'senhaboa123', temas: 'remover' });

      expect(res.status).toBe(422);
    });

    it('anonimiza a conta, remove os temas e derruba as sessões', async () => {
      const eu = await novaConta();
      await Theme.create(temaDe(eu.id));

      const res = await request(app)
        .delete(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ senha: 'senhaboa123', confirmacao: 'EXCLUIR', temas: 'remover' });

      expect(res.status).toBe(200);
      expect(res.body.dados.temasRemovidos).toBe(1);

      const depois = await User.findById(eu.id).select('+senhaHash');
      expect(depois.nome).toBe('Conta removida');
      expect(depois.email).toMatch(/@auravision\.invalid$/);
      expect(depois.senhaHash).toBeNull();
      expect(depois.provedores).toHaveLength(0);
      expect(depois.preferencias).toBeNull();
      expect(depois.deletedAt).toBeInstanceOf(Date);

      // Tema sai do ar e a sessão morre.
      expect(await Theme.countDocuments({ deletedAt: null })).toBe(0);
      expect(await RefreshToken.countDocuments({ revogadoEm: null })).toBe(0);
      expect((await request(app).post(API('/auth/refresh')).set('Cookie', eu.cookie)).status).toBe(401);
    });

    it('mantém os temas publicados quando a pessoa escolhe manter anônimo', async () => {
      const eu = await novaConta();
      await Theme.create(temaDe(eu.id));

      const res = await request(app)
        .delete(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ senha: 'senhaboa123', confirmacao: 'EXCLUIR', temas: 'manter_anonimo' });

      expect(res.status).toBe(200);
      expect(await Theme.countDocuments({ status: 'publicado', deletedAt: null })).toBe(1);
    });

    it('o perfil da conta removida some da listagem pública', async () => {
      const eu = await novaConta();
      await request(app)
        .delete(API('/users/me'))
        .set('Authorization', eu.auth)
        .send({ senha: 'senhaboa123', confirmacao: 'EXCLUIR', temas: 'remover' });

      const res = await request(app).get(API(`/users/${eu.handle}`));
      expect(res.status).toBe(404);
    });
  });

  describe('isolamento entre contas', () => {
    it('cada pessoa só enxerga os próprios temas em /users/me/temas', async () => {
      const a = await novaConta('a@exemplo.com', 'Pessoa A');
      const b = await novaConta('b@exemplo.com', 'Pessoa B');
      await Theme.create(temaDe(a.id, 'Tema da A'));
      await Theme.create(temaDe(b.id, 'Tema da B'));

      const res = await request(app).get(API('/users/me/temas')).set('Authorization', a.auth);

      expect(res.status).toBe(200);
      expect(res.body.dados).toHaveLength(1);
      expect(res.body.dados[0].titulo).toBe('Tema da A');
    });

    it('a preferência de uma conta não vaza para a outra', async () => {
      const a = await novaConta('a@exemplo.com', 'Pessoa A');
      const b = await novaConta('b@exemplo.com', 'Pessoa B');

      await request(app)
        .put(API('/users/me/preferencias'))
        .set('Authorization', a.auth)
        .send({ preferencias: CONFIG_DO_PAINEL });

      const res = await request(app).get(API('/users/me/preferencias')).set('Authorization', b.auth);
      expect(res.body.dados.preferencias).toBeNull();
    });
  });
});
