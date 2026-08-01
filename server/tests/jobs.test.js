import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } from './helpers/db.js';
import { TODOS_OS_MODELS } from '../src/models/index.js';
import { User } from '../src/models/User.js';
import { Theme } from '../src/models/Theme.js';
import { Comment } from '../src/models/Comment.js';
import { Reaction } from '../src/models/Reaction.js';
import { env } from '../src/config/env.js';
import { LAYOUT_PADRAO, POSICOES_PADRAO } from '../src/constants/dominio.js';
import { gerarSlug } from '../src/utils/slug.js';

const API = (rota) => `${PREFIXO_API}${rota}`;
const SEGREDO = env.CRON_SECRET;

const CORES = {
  primary: '#00ff41', secondary: '#008f11', background: '#000803', surface: '#02160a',
  card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px'
};

async function temaCom(metrics, autorId) {
  return Theme.create({
    autorId,
    titulo: 'Tema do Job',
    slug: gerarSlug('tema-do-job'),
    categoria: 'Cyberpunk',
    manifest: { customColors: CORES, hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO } },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
    status: 'publicado',
    publicadoEm: new Date(),
    metrics
  });
}

describe('tarefas agendadas', () => {
  let autor;

  beforeAll(async () => {
    await subirBancoEmMemoria();
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
    autor = await User.create({
      nome: 'Autora Job', handle: 'autora_job', email: 'job@exemplo.com', emailVerificado: true
    });
  });

  describe('proteção por CRON_SECRET', () => {
    for (const rota of ['/jobs/flush', '/jobs/recalc-hot', '/jobs/reconcile']) {
      it(`${rota} recusa quem não tem o segredo`, async () => {
        const semNada = await request(app).post(API(rota));
        const errado = await request(app).post(API(rota)).set('X-Cron-Secret', 'chute');

        expect(semNada.status).toBe(403);
        expect(errado.status).toBe(403);
        expect(errado.body.erro.codigo).toBe('SEM_PERMISSAO');
      });
    }

    it('aceita o segredo por header próprio e por Bearer (cron do Vercel)', async () => {
      const porHeader = await request(app).post(API('/jobs/flush')).set('X-Cron-Secret', SEGREDO);
      const porBearer = await request(app).get(API('/jobs/flush')).set('Authorization', `Bearer ${SEGREDO}`);

      expect(porHeader.status).toBe(200);
      expect(porBearer.status).toBe(200);
    });

    it('segredo de tamanho diferente não derruba a comparação', async () => {
      const res = await request(app).post(API('/jobs/flush')).set('X-Cron-Secret', 'x');
      expect(res.status).toBe(403);
    });
  });

  describe('reconcile', () => {
    it('corrige contador inflado e contador zerado', async () => {
      // Diz que tem 99 comentários e 99 reações, mas não tem nenhum.
      const inflado = await temaCom(
        { downloads: 5, visualizacoes: 10, comentarios: 99, reacoes: 99, reacoesPorTipo: {} },
        autor._id
      );
      // Diz que tem 0, mas tem 2 comentários e 1 reação de verdade.
      const zerado = await temaCom(
        { downloads: 0, visualizacoes: 0, comentarios: 0, reacoes: 0, reacoesPorTipo: {} },
        autor._id
      );
      await Comment.create({ themeId: zerado._id, autorId: autor._id, corpo: 'oi' });
      await Comment.create({ themeId: zerado._id, autorId: autor._id, corpo: 'de novo' });
      await Reaction.create({ themeId: zerado._id, userId: autor._id, tipo: 'fire' });

      const res = await request(app).post(API('/jobs/reconcile')).set('X-Cron-Secret', SEGREDO);

      expect(res.status).toBe(200);
      expect(res.body.dados.temasCorrigidos).toBe(2);

      const depoisInflado = await Theme.findById(inflado._id);
      const depoisZerado = await Theme.findById(zerado._id);

      expect(depoisInflado.metrics.comentarios).toBe(0);
      expect(depoisInflado.metrics.reacoes).toBe(0);
      // downloads não é recontado: não há documento por download além do TTL.
      expect(depoisInflado.metrics.downloads).toBe(5);
      expect(depoisZerado.metrics.comentarios).toBe(2);
      expect(depoisZerado.metrics.reacoes).toBe(1);
    });

    it('não conta comentário removido', async () => {
      const tema = await temaCom(
        { downloads: 0, visualizacoes: 0, comentarios: 5, reacoes: 0, reacoesPorTipo: {} },
        autor._id
      );
      await Comment.create({ themeId: tema._id, autorId: autor._id, corpo: 'vivo' });
      await Comment.create({ themeId: tema._id, autorId: autor._id, corpo: 'morto', deletedAt: new Date() });

      await request(app).post(API('/jobs/reconcile')).set('X-Cron-Secret', SEGREDO);

      expect((await Theme.findById(tema._id)).metrics.comentarios).toBe(1);
    });

    it('não faz nada quando os contadores já batem', async () => {
      await temaCom(
        { downloads: 3, visualizacoes: 7, comentarios: 0, reacoes: 0, reacoesPorTipo: {} },
        autor._id
      );

      const res = await request(app).post(API('/jobs/reconcile')).set('X-Cron-Secret', SEGREDO);
      expect(res.body.dados.temasCorrigidos).toBe(0);
    });
  });

  describe('recalc-hot', () => {
    it('recalcula o hotScore a partir das métricas atuais', async () => {
      const tema = await temaCom(
        { downloads: 100, visualizacoes: 10, comentarios: 4, reacoes: 40, reacoesPorTipo: {} },
        autor._id
      );
      await Theme.updateOne({ _id: tema._id }, { $set: { hotScore: 0 } });

      const res = await request(app).post(API('/jobs/recalc-hot')).set('X-Cron-Secret', SEGREDO);

      expect(res.status).toBe(200);
      expect(res.body.dados.atualizados).toBe(1);
      expect((await Theme.findById(tema._id)).hotScore).toBeGreaterThan(0);
    });

    it('é idempotente: rodar de novo não altera nada', async () => {
      await temaCom(
        { downloads: 10, visualizacoes: 1, comentarios: 1, reacoes: 2, reacoesPorTipo: {} },
        autor._id
      );

      await request(app).post(API('/jobs/recalc-hot')).set('X-Cron-Secret', SEGREDO);
      const segunda = await request(app).post(API('/jobs/recalc-hot')).set('X-Cron-Secret', SEGREDO);

      expect(segunda.body.dados.atualizados).toBe(0);
    });
  });

  describe('flush', () => {
    it('grava as visualizações que o detalhe do tema acumulou', async () => {
      const tema = await temaCom(
        { downloads: 0, visualizacoes: 0, comentarios: 0, reacoes: 0, reacoesPorTipo: {} },
        autor._id
      );

      // Três visitas anônimas ao detalhe.
      for (let i = 0; i < 3; i += 1) await request(app).get(API(`/themes/${tema._id}`));

      const res = await request(app).post(API('/jobs/flush')).set('X-Cron-Secret', SEGREDO);

      expect(res.status).toBe(200);
      expect((await Theme.findById(tema._id)).metrics.visualizacoes).toBe(3);
    });

    it('flush com buffer vazio não faz escrita', async () => {
      await request(app).post(API('/jobs/flush')).set('X-Cron-Secret', SEGREDO);
      const res = await request(app).post(API('/jobs/flush')).set('X-Cron-Secret', SEGREDO);

      expect(res.body.dados.temasAtualizados).toBe(0);
    });
  });
});
