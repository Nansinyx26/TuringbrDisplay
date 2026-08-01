import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } from './helpers/db.js';
import {
  User,
  Theme,
  Reaction,
  Bookmark,
  Download,
  Report,
  RefreshToken,
  Notification,
  AuditLog,
  TODOS_OS_MODELS
} from '../src/models/index.js';
import {
  LAYOUT_PADRAO,
  POSICOES_PADRAO,
  RESOLUCAO_TURZX,
  TTL_DOWNLOADS_SEG,
  TTL_NOTIFICACOES_SEG,
  TTL_AUDITORIA_SEG
} from '../src/constants/dominio.js';
import { gerarSlug, gerarHandle, normalizarTag } from '../src/utils/slug.js';
import { calcularHotScore } from '../src/utils/hotScore.js';

async function criarUsuario(extra = {}) {
  return User.create({
    nome: 'Fulana de Teste',
    handle: `fulana_${Math.random().toString(36).slice(2, 8)}`,
    email: `${Math.random().toString(36).slice(2, 10)}@exemplo.com`,
    ...extra
  });
}

function temaValido(autorId, extra = {}) {
  return {
    autorId,
    titulo: 'Matrix na Telinha',
    slug: gerarSlug('Matrix na Telinha'),
    categoria: 'Cyberpunk',
    manifest: {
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
      hud: { style: 'cyber', layout: { ...LAYOUT_PADRAO }, posicoes: { ...POSICOES_PADRAO } }
    },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
    ...extra
  };
}

describe('models', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    // autoIndex é false em runtime; a suíte cria os índices para poder testá-los.
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
  });

  describe('User', () => {
    it('nunca devolve senhaHash numa consulta comum', async () => {
      const criado = await criarUsuario({ senhaHash: 'hash-secreto' });
      const lido = await User.findById(criado._id);

      expect(lido.senhaHash).toBeUndefined();
      const comSenha = await User.findById(criado._id).select('+senhaHash');
      expect(comSenha.senhaHash).toBe('hash-secreto');
    });

    it('deixa a mesma conta ter provedor local e google', async () => {
      const u = await criarUsuario({
        provedores: [
          { provider: 'local', providerId: null },
          { provider: 'google', providerId: '11223344' }
        ]
      });

      expect(u.temProvedor('local')).toBe(true);
      expect(u.temProvedor('google')).toBe(true);
    });

    it('recusa e-mail duplicado', async () => {
      await criarUsuario({ email: 'igual@exemplo.com' });
      await expect(criarUsuario({ email: 'igual@exemplo.com' })).rejects.toMatchObject({ code: 11000 });
    });

    it('só permite publicar com e-mail verificado', async () => {
      const naoVerificada = await criarUsuario({ emailVerificado: false });
      const verificada = await criarUsuario({ emailVerificado: true });

      expect(naoVerificada.podePublicar()).toBe(false);
      expect(verificada.podePublicar()).toBe(true);
    });

    it('não expõe e-mail no perfil público', async () => {
      const u = await criarUsuario();
      expect(u.perfilPublico()).not.toHaveProperty('email');
    });
  });

  describe('Theme', () => {
    it('guarda os 50 widgets com posição, não só os 9 ligados', async () => {
      const autor = await criarUsuario();
      const tema = await Theme.create(temaValido(autor._id));

      expect(tema.manifest.hud.layout.size).toBe(Object.keys(LAYOUT_PADRAO).length);
      expect(tema.manifest.hud.layout.size).toBe(50);
      expect(tema.manifest.hud.posicoes.get('cpu')).toMatchObject({ x: 25, y: 70 });
      expect(tema.resolucao).toBe(RESOLUCAO_TURZX);
    });

    it('recusa widget que não existe na biblioteca do painel', async () => {
      const autor = await criarUsuario();
      const invalido = temaValido(autor._id);
      invalido.manifest.hud.layout = { widget_inventado: true };

      await expect(Theme.create(invalido)).rejects.toThrow(/não existe na biblioteca/);
    });

    it('recusa cor fora do formato hex', async () => {
      const autor = await criarUsuario();
      const invalido = temaValido(autor._id);
      invalido.manifest.customColors.primary = 'verde';

      await expect(Theme.create(invalido)).rejects.toThrow();
    });

    it('recusa cena nativa desconhecida', async () => {
      const autor = await criarUsuario();
      const invalido = temaValido(autor._id, { fundo: { origem: 'nativo', sceneId: 'nao-existe' } });

      await expect(Theme.create(invalido)).rejects.toThrow(/Cena nativa desconhecida/);
    });

    it('recusa mais de 8 tags', async () => {
      const autor = await criarUsuario();
      const invalido = temaValido(autor._id, { tags: Array.from({ length: 9 }, (_, i) => `t${i}`) });

      await expect(Theme.create(invalido)).rejects.toThrow(/no máximo 8 tags/);
    });

    it('recusa slug duplicado', async () => {
      const autor = await criarUsuario();
      const slug = 'slug-fixo-1234';
      await Theme.create(temaValido(autor._id, { slug }));

      await expect(Theme.create(temaValido(autor._id, { slug }))).rejects.toMatchObject({ code: 11000 });
    });

    it('nasce como rascunho e não conta como público', async () => {
      const autor = await criarUsuario();
      const tema = await Theme.create(temaValido(autor._id));

      expect(tema.status).toBe('rascunho');
      expect(tema.estaPublico()).toBe(false);
    });

    it('tem índice de texto único com pesos na busca', async () => {
      const indices = await Theme.collection.indexes();
      const texto = indices.filter((i) => i.name === 'busca_texto');

      expect(texto).toHaveLength(1);
      expect(texto[0].weights).toMatchObject({ titulo: 5, tags: 3, descricao: 1 });
    });

    it('tem índice composto para cada ordenação do feed', async () => {
      const chaves = (await Theme.collection.indexes()).map((i) => JSON.stringify(i.key));

      expect(chaves).toContain(JSON.stringify({ status: 1, publicadoEm: -1, _id: -1 }));
      expect(chaves).toContain(JSON.stringify({ status: 1, hotScore: -1, _id: -1 }));
      expect(chaves).toContain(JSON.stringify({ status: 1, 'metrics.downloads': -1, _id: -1 }));
    });
  });

  describe('Reaction / Bookmark', () => {
    it('impede a mesma reação duas vezes (base do toggle)', async () => {
      const [autor, tema] = await Promise.all([criarUsuario(), null]);
      const t = await Theme.create(temaValido(autor._id));
      void tema;

      await Reaction.create({ themeId: t._id, userId: autor._id, tipo: 'fire' });
      await expect(
        Reaction.create({ themeId: t._id, userId: autor._id, tipo: 'fire' })
      ).rejects.toMatchObject({ code: 11000 });
    });

    it('deixa a mesma pessoa reagir com tipos diferentes', async () => {
      const autor = await criarUsuario();
      const t = await Theme.create(temaValido(autor._id));

      await Reaction.create({ themeId: t._id, userId: autor._id, tipo: 'fire' });
      await Reaction.create({ themeId: t._id, userId: autor._id, tipo: 'star' });

      expect(await Reaction.countDocuments({ themeId: t._id })).toBe(2);
    });

    it('impede favoritar o mesmo tema duas vezes', async () => {
      const autor = await criarUsuario();
      const t = await Theme.create(temaValido(autor._id));

      await Bookmark.create({ userId: autor._id, themeId: t._id });
      await expect(Bookmark.create({ userId: autor._id, themeId: t._id })).rejects.toMatchObject({
        code: 11000
      });
    });
  });

  describe('Report', () => {
    it('impede a mesma pessoa denunciar o mesmo alvo duas vezes', async () => {
      const autor = await criarUsuario();
      const t = await Theme.create(temaValido(autor._id));
      const denuncia = { tipoAlvo: 'theme', alvoId: t._id, denuncianteId: autor._id, motivo: 'spam' };

      await Report.create(denuncia);
      await expect(Report.create(denuncia)).rejects.toMatchObject({ code: 11000 });
    });
  });

  describe('TTL exigido pelos 512 MB do M0', () => {
    const ttlDe = (indices, campo) =>
      indices.find((i) => i.key[campo] !== undefined && i.expireAfterSeconds !== undefined)
        ?.expireAfterSeconds;

    it('expira downloads em 90 dias', async () => {
      expect(ttlDe(await Download.collection.indexes(), 'createdAt')).toBe(TTL_DOWNLOADS_SEG);
    });

    it('expira notificações em 90 dias', async () => {
      expect(ttlDe(await Notification.collection.indexes(), 'createdAt')).toBe(TTL_NOTIFICACOES_SEG);
    });

    it('expira auditoria em 180 dias', async () => {
      expect(ttlDe(await AuditLog.collection.indexes(), 'createdAt')).toBe(TTL_AUDITORIA_SEG);
    });

    it('expira refresh token na data de expiração', async () => {
      expect(ttlDe(await RefreshToken.collection.indexes(), 'expiraEm')).toBe(0);
    });
  });

  describe('utilitários', () => {
    it('gera slug sem acento e com sufixo de 4 chars', () => {
      const slug = gerarSlug('Nebulosa do Espaço Profundo');
      expect(slug).toMatch(/^nebulosa-do-espaco-profundo-[a-z0-9]{4}$/);
    });

    it('gera handle válido a partir de nome com acento', () => {
      expect(gerarHandle('José da Silva')).toMatch(/^[a-z0-9_]{3,20}$/);
    });

    it('normaliza tag para minúscula sem acento', () => {
      expect(normalizarTag('Espaço Profundo')).toBe('espaco-profundo');
    });

    it('dá hotScore maior para o tema mais recente com o mesmo engajamento', () => {
      const base = { downloads: 10, reacoes: 5, comentarios: 2 };
      const novo = calcularHotScore({ ...base, publicadoEm: new Date('2026-07-01') });
      const antigo = calcularHotScore({ ...base, publicadoEm: new Date('2025-07-01') });

      expect(novo).toBeGreaterThan(antigo);
    });

    it('dá hotScore maior para o tema mais baixado na mesma data', () => {
      const quando = new Date('2026-07-01');
      const popular = calcularHotScore({ downloads: 500, publicadoEm: quando });
      const parado = calcularHotScore({ downloads: 1, publicadoEm: quando });

      expect(popular).toBeGreaterThan(parado);
    });
  });

  it('registra todos os models no barrel (senão ficam sem índice em produção)', () => {
    const registrados = TODOS_OS_MODELS.map((m) => m.modelName).sort();
    expect(registrados).toEqual(Object.keys(mongoose.models).sort());
  });
});
