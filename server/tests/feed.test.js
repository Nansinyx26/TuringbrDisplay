import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria } from './helpers/db.js';
import { TODOS_OS_MODELS } from '../src/models/index.js';
import { User } from '../src/models/User.js';
import { Theme } from '../src/models/Theme.js';
import { Reaction } from '../src/models/Reaction.js';
import { Bookmark } from '../src/models/Bookmark.js';
import { LAYOUT_PADRAO, POSICOES_PADRAO, CATEGORIAS_TEMA, ESTILOS_HUD } from '../src/constants/dominio.js';
import { gerarSlug } from '../src/utils/slug.js';
import { calcularHotScore } from '../src/utils/hotScore.js';
import { ORDENACOES_DO_FEED } from '../src/services/feedService.js';

const API = (rota) => `${PREFIXO_API}${rota}`;
const TOTAL = 500;

const CORES = {
  primary: '#00ff41', secondary: '#008f11', background: '#000803', surface: '#02160a',
  card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px'
};

let autor;
let leitor;
let authLeitor;

// Uma população de 500 temas montada uma vez: é o volume que a Fase 4 exige
// para o critério de performance.
async function popular() {
  autor = await User.create({
    nome: 'Autora do Feed',
    handle: 'autora_feed',
    email: 'autora@exemplo.com',
    emailVerificado: true
  });

  const agora = Date.now();
  const docs = [];

  for (let i = 0; i < TOTAL; i += 1) {
    const publicadoEm = new Date(agora - i * 60_000);
    const metrics = {
      downloads: (i * 7) % 400,
      visualizacoes: (i * 13) % 900,
      comentarios: i % 11,
      reacoes: (i * 3) % 250,
      reacoesPorTipo: { like: i % 20, fire: i % 7, mind: i % 5, star: i % 3, rocket: i % 2 }
    };

    docs.push({
      autorId: autor._id,
      titulo: `Tema ${String(i).padStart(3, '0')} ${i % 50 === 0 ? 'Nebulosa Espacial' : 'Comum'}`,
      slug: gerarSlug(`tema-${i}`),
      descricao: i % 50 === 0 ? 'Uma nebulosa profunda para a telinha.' : 'Tema de teste do feed.',
      categoria: CATEGORIAS_TEMA[i % CATEGORIAS_TEMA.length],
      tags: [`tag${i % 7}`, 'feed'],
      manifest: {
        customColors: CORES,
        hud: {
          style: ESTILOS_HUD[i % ESTILOS_HUD.length],
          layout: { ...LAYOUT_PADRAO },
          posicoes: { ...POSICOES_PADRAO }
        }
      },
      fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
      status: 'publicado',
      visibilidade: 'publico',
      oficial: i % 100 === 0,
      metrics,
      hotScore: calcularHotScore({ ...metrics, publicadoEm }),
      publicadoEm
    });
  }

  // Ruído que NUNCA pode aparecer no feed público.
  docs.push({
    autorId: autor._id, titulo: 'Rascunho Secreto', slug: gerarSlug('rascunho-secreto'),
    categoria: 'Abstrato', manifest: { customColors: CORES, hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO } },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' }, status: 'rascunho'
  });
  docs.push({
    autorId: autor._id, titulo: 'Nao Listado', slug: gerarSlug('nao-listado'),
    categoria: 'Abstrato', manifest: { customColors: CORES, hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO } },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
    status: 'publicado', visibilidade: 'nao_listado', publicadoEm: new Date()
  });
  docs.push({
    autorId: autor._id, titulo: 'Removido', slug: gerarSlug('removido'),
    categoria: 'Abstrato', manifest: { customColors: CORES, hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO } },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
    status: 'publicado', publicadoEm: new Date(), deletedAt: new Date()
  });

  await Theme.insertMany(docs, { ordered: false });
}

describe('feed', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
    await popular();

    const reg = await request(app)
      .post(API('/auth/register'))
      .send({ nome: 'Leitor Teste', email: 'leitor@exemplo.com', senha: 'senhaboa123', aceiteTermos: true });
    leitor = reg.body.dados.usuario;
    authLeitor = `Bearer ${reg.body.dados.accessToken}`;
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  describe('listagem básica', () => {
    it('devolve a primeira página com cursor', async () => {
      const res = await request(app).get(API('/feed?ordenar=recentes&limite=20'));

      expect(res.status).toBe(200);
      expect(res.body.dados).toHaveLength(20);
      expect(res.body.meta.proximoCursor).toBeTypeOf('string');
      expect(res.body.dados[0].autor.handle).toBe('autora_feed');
    });

    it('não mostra rascunho, não listado nem removido', async () => {
      const titulos = new Set();
      let cursor = null;

      // Varre o feed inteiro.
      for (let i = 0; i < 30; i += 1) {
        const url = `/feed?ordenar=recentes&limite=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
        const res = await request(app).get(API(url));
        for (const t of res.body.dados) titulos.add(t.titulo);
        cursor = res.body.meta.proximoCursor;
        if (!cursor) break;
      }

      expect(titulos.size).toBe(TOTAL);
      expect(titulos.has('Rascunho Secreto')).toBe(false);
      expect(titulos.has('Nao Listado')).toBe(false);
      expect(titulos.has('Removido')).toBe(false);
    });

    it('não manda o manifest inteiro no card (economia de tráfego do M0)', async () => {
      const res = await request(app).get(API('/feed?limite=5'));
      const card = res.body.dados[0];

      expect(card.hudStyle).toBeTypeOf('string');
      expect(card.cores).toBeTypeOf('object');
      expect(card.manifest).toBeUndefined();
    });
  });

  describe('ordenações', () => {
    for (const ordem of ['recentes', 'hot', 'downloads', 'populares']) {
      it(`ordena por ${ordem} de forma decrescente`, async () => {
        const res = await request(app).get(API(`/feed?ordenar=${ordem}&limite=30`));
        const valores = res.body.dados.map((t) =>
          ordem === 'recentes' ? new Date(t.publicadoEm).getTime()
            : ordem === 'hot' ? t.hotScore
              : ordem === 'downloads' ? t.metrics.downloads
                : t.metrics.reacoes
        );

        expect(res.status).toBe(200);
        expect(valores).toEqual([...valores].sort((a, b) => b - a));
      });
    }

    it('recusa ordenação desconhecida', async () => {
      const res = await request(app).get(API('/feed?ordenar=aleatorio'));
      expect(res.status).toBe(422);
    });
  });

  describe('cursor', () => {
    it('percorre 500 temas sem repetir nem pular nenhum', async () => {
      const vistos = [];
      let cursor = null;
      let paginas = 0;

      do {
        const url = `/feed?ordenar=hot&limite=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
        const res = await request(app).get(API(url));
        expect(res.status).toBe(200);
        vistos.push(...res.body.dados.map((t) => t.id));
        cursor = res.body.meta.proximoCursor;
        paginas += 1;
      } while (cursor && paginas < 40);

      expect(vistos).toHaveLength(TOTAL);
      expect(new Set(vistos).size).toBe(TOTAL);
      expect(cursor).toBeNull();
    });

    it('a última página vem com proximoCursor nulo', async () => {
      const res = await request(app).get(API('/feed?ordenar=recentes&limite=50&cursor=' +
        encodeURIComponent(await ultimoCursor('recentes', 50))));

      expect(res.body.meta.proximoCursor).toBeNull();
    });

    it('recusa cursor corrompido com mensagem em pt-BR', async () => {
      const res = await request(app).get(API('/feed?cursor=lixo-que-nao-decodifica'));

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('CURSOR_INVALIDO');
      expect(res.body.erro.mensagem).toContain('Recarregue');
    });
  });

  describe('filtros', () => {
    it('filtra por categoria', async () => {
      const res = await request(app).get(API('/feed?categoria=Cyberpunk&limite=50'));

      expect(res.status).toBe(200);
      expect(res.body.dados.length).toBeGreaterThan(0);
      expect(res.body.dados.every((t) => t.categoria === 'Cyberpunk')).toBe(true);
    });

    it('filtra por estilo de HUD', async () => {
      const res = await request(app).get(API('/feed?hudStyle=neon&limite=50'));

      expect(res.body.dados.length).toBeGreaterThan(0);
      expect(res.body.dados.every((t) => t.hudStyle === 'neon')).toBe(true);
    });

    it('filtra por tags', async () => {
      const res = await request(app).get(API('/feed?tags=tag3&limite=50'));

      expect(res.body.dados.length).toBeGreaterThan(0);
      expect(res.body.dados.every((t) => t.tags.includes('tag3'))).toBe(true);
    });

    it('filtra por autor pelo handle', async () => {
      const res = await request(app).get(API('/feed?autor=autora_feed&limite=10'));
      expect(res.body.dados).toHaveLength(10);
    });

    it('autor inexistente devolve lista vazia, não o feed inteiro', async () => {
      const res = await request(app).get(API('/feed?autor=nao_existe_ai&limite=10'));

      expect(res.status).toBe(200);
      expect(res.body.dados).toHaveLength(0);
    });

    it('filtra os oficiais', async () => {
      const res = await request(app).get(API('/feed?oficial=true&limite=50'));

      expect(res.body.dados.length).toBeGreaterThan(0);
      expect(res.body.dados.every((t) => t.oficial === true)).toBe(true);
    });

    it('combina categoria com ordenação', async () => {
      const res = await request(app).get(API('/feed?categoria=Retro&ordenar=downloads&limite=20'));
      const baixados = res.body.dados.map((t) => t.metrics.downloads);

      expect(res.body.dados.every((t) => t.categoria === 'Retro')).toBe(true);
      expect(baixados).toEqual([...baixados].sort((a, b) => b - a));
    });
  });

  describe('busca textual', () => {
    it('acha por palavra do título mesmo com acento', async () => {
      const res = await request(app).get(API('/feed?busca=nebulosa espacial&limite=20'));

      expect(res.status).toBe(200);
      expect(res.body.dados.length).toBeGreaterThan(0);
      expect(res.body.dados.every((t) => t.titulo.includes('Nebulosa'))).toBe(true);
    });

    it('busca sem resultado devolve lista vazia', async () => {
      const res = await request(app).get(API('/feed?busca=xyzabcnaoexiste'));

      expect(res.status).toBe(200);
      expect(res.body.dados).toHaveLength(0);
      expect(res.body.meta.proximoCursor).toBeNull();
    });

    it('exige pelo menos 2 caracteres', async () => {
      const res = await request(app).get(API('/feed?busca=a'));
      expect(res.status).toBe(422);
    });
  });

  describe('marcas do usuário logado', () => {
    it('anônimo recebe minhaReacao nula e favoritado falso', async () => {
      const res = await request(app).get(API('/feed?limite=5'));

      expect(res.body.dados[0].minhaReacao).toBeNull();
      expect(res.body.dados[0].favoritado).toBe(false);
    });

    it('logado recebe as próprias reações e favoritos', async () => {
      const primeiros = (await request(app).get(API('/feed?ordenar=hot&limite=3'))).body.dados;

      await Reaction.create({ themeId: primeiros[0].id, userId: leitor.id, tipo: 'fire' });
      await Reaction.create({ themeId: primeiros[0].id, userId: leitor.id, tipo: 'star' });
      await Bookmark.create({ themeId: primeiros[1].id, userId: leitor.id });

      const res = await request(app).get(API('/feed?ordenar=hot&limite=3')).set('Authorization', authLeitor);

      expect(res.body.dados[0].minhaReacao.sort()).toEqual(['fire', 'star']);
      expect(res.body.dados[0].favoritado).toBe(false);
      expect(res.body.dados[1].favoritado).toBe(true);
      expect(res.body.dados[2].minhaReacao).toBeNull();
    });
  });

  describe('cache', () => {
    it('devolve ETag e Cache-Control no feed anônimo', async () => {
      const res = await request(app).get(API('/feed?limite=5'));

      expect(res.headers.etag).toMatch(/^W\//);
      expect(res.headers['cache-control']).toBe('public, max-age=30');
    });

    it('responde 304 quando o ETag bate', async () => {
      const primeira = await request(app).get(API('/feed?limite=5'));

      const segunda = await request(app)
        .get(API('/feed?limite=5'))
        .set('If-None-Match', primeira.headers.etag);

      expect(segunda.status).toBe(304);
      expect(segunda.body).toEqual({});
    });

    it('NÃO deixa a resposta de quem está logado ir para cache compartilhado', async () => {
      const res = await request(app).get(API('/feed?limite=5')).set('Authorization', authLeitor);

      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(res.headers.etag).toBeUndefined();
    });
  });

  describe('performance — critério de aceite da Fase 4', () => {
    it('cada ordenação é servida por IXSCAN, sem SORT em memória', async () => {
      for (const [nome, { campo }] of Object.entries(ORDENACOES_DO_FEED)) {
        const explicacao = await Theme.collection
          .find({ status: 'publicado', visibilidade: 'publico', deletedAt: null })
          .sort({ [campo]: -1, _id: -1 })
          .limit(20)
          .explain('executionStats');

        const estagios = [];
        let atual = explicacao.executionStats.executionStages;
        while (atual) {
          estagios.push(atual.stage);
          atual = atual.inputStage;
        }

        expect(estagios, `${nome}: sort em memória`).not.toContain('SORT');
        expect(estagios, `${nome}: varredura completa`).not.toContain('COLLSCAN');
        expect(estagios, `${nome}: sem uso de índice`).toContain('IXSCAN');
      }
    });

    it(`responde em menos de 200ms com ${TOTAL} temas`, async () => {
      // Descarta a primeira: mede o caminho quente, não o aquecimento.
      await request(app).get(API('/feed?ordenar=hot&limite=20'));

      const medicoes = [];
      for (const ordem of ['recentes', 'hot', 'downloads', 'populares']) {
        const inicio = performance.now();
        const res = await request(app).get(API(`/feed?ordenar=${ordem}&limite=20`));
        medicoes.push({ ordem, ms: performance.now() - inicio, itens: res.body.dados.length });
      }

      for (const m of medicoes) {
        expect(m.itens).toBe(20);
        expect(m.ms, `${m.ordem} levou ${m.ms.toFixed(0)}ms`).toBeLessThan(200);
      }
    });

    it('examina só a página pedida, não a coleção inteira', async () => {
      const explicacao = await Theme.collection
        .find({ status: 'publicado', visibilidade: 'publico', deletedAt: null })
        .sort({ hotScore: -1, _id: -1 })
        .limit(20)
        .explain('executionStats');

      // Tolerância para os documentos filtrados por visibilidade/deletedAt.
      expect(explicacao.executionStats.totalDocsExamined).toBeLessThan(50);
      expect(explicacao.executionStats.nReturned).toBe(20);
    });
  });

  describe('nuvem de tags', () => {
    it('lista tags para o autocomplete', async () => {
      await request(app).get(API('/tags'));
      const res = await request(app).get(API('/tags?limite=5'));

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.dados)).toBe(true);
    });
  });
});

// Devolve o cursor que, ao ser usado, entrega a ÚLTIMA página.
async function ultimoCursor(ordem, limite) {
  let cursor = null;

  for (let i = 0; i < 40; i += 1) {
    const url = `/feed?ordenar=${ordem}&limite=${limite}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const res = await request(app).get(API(url));
    if (!res.body.meta.proximoCursor) return cursor;
    cursor = res.body.meta.proximoCursor;
  }
  return cursor;
}
