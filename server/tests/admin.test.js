import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } from './helpers/db.js';
import { criarStorageFalso } from './helpers/storageFalso.js';
import { usarStorage } from '../src/services/storage/index.js';
import { TODOS_OS_MODELS } from '../src/models/index.js';
import { User } from '../src/models/User.js';
import { Theme } from '../src/models/Theme.js';
import { Report } from '../src/models/Report.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { LAYOUT_PADRAO, POSICOES_PADRAO } from '../src/constants/dominio.js';
import { gerarSlug } from '../src/utils/slug.js';

const API = (rota) => `${PREFIXO_API}${rota}`;

const CORES = {
  primary: '#00ff41', secondary: '#008f11', background: '#000803', surface: '#02160a',
  card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px'
};

let autora;
let denunciante;
let moderador;
let admin;

async function conta(nome, email, papel = 'user') {
  const res = await request(app)
    .post(API('/auth/register'))
    .send({ nome, email, senha: 'senhaboa123', aceiteTermos: true });

  const id = res.body.dados.usuario.id;
  await User.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $set: { emailVerificado: true, papel, createdAt: new Date(Date.now() - 8 * 864e5) } }
  );

  return { id, nome, auth: `Bearer ${res.body.dados.accessToken}` };
}

async function criarTema(autorId, extra = {}) {
  const titulo = extra.titulo ?? 'Tema Denunciável';
  return Theme.create({
    autorId,
    titulo,
    slug: gerarSlug(titulo),
    categoria: 'Cyberpunk',
    tags: ['moderacao'],
    manifest: { customColors: CORES, hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO } },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
    status: 'publicado',
    visibilidade: 'publico',
    publicadoEm: new Date(),
    ...extra
  });
}

describe('moderação e admin', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
    usarStorage(criarStorageFalso());
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
    autora = await conta('Autora Teste', 'autora@exemplo.com');
    denunciante = await conta('Denunciante Teste', 'denuncia@exemplo.com');
    moderador = await conta('Moderador Teste', 'mod@exemplo.com', 'moderator');
    admin = await conta('Admin Teste', 'admin@exemplo.com', 'admin');
  });

  describe('barreira de papel', () => {
    const rotasProtegidas = [
      ['get', '/admin/temas'],
      ['get', '/admin/reports'],
      ['get', '/admin/metricas'],
      ['get', '/admin/auditoria']
    ];

    for (const [metodo, rota] of rotasProtegidas) {
      it(`${rota} recusa anônimo e usuário comum`, async () => {
        const anonimo = await request(app)[metodo](API(rota));
        const comum = await request(app)[metodo](API(rota)).set('Authorization', autora.auth);

        expect(anonimo.status).toBe(401);
        expect(comum.status).toBe(403);
        expect(comum.body.erro.codigo).toBe('SEM_PERMISSAO');
      });
    }

    it('moderador e admin passam', async () => {
      expect((await request(app).get(API('/admin/metricas')).set('Authorization', moderador.auth)).status).toBe(200);
      expect((await request(app).get(API('/admin/metricas')).set('Authorization', admin.auth)).status).toBe(200);
    });
  });

  describe('denúncias', () => {
    it('registra a denúncia de um tema', async () => {
      const tema = await criarTema(autora.id);

      const res = await request(app).post(API('/reports')).set('Authorization', denunciante.auth)
        .send({ tipoAlvo: 'theme', alvoId: String(tema._id), motivo: 'plagio', detalhe: 'Copiou de outro autor.' });

      expect(res.status).toBe(201);
      expect(res.body.dados.status).toBe('aberto');
      expect(res.body.dados.mensagem).toContain('moderação');
    });

    it('impede a mesma pessoa denunciar o mesmo alvo duas vezes', async () => {
      const tema = await criarTema(autora.id);
      const denuncia = { tipoAlvo: 'theme', alvoId: String(tema._id), motivo: 'spam' };

      await request(app).post(API('/reports')).set('Authorization', denunciante.auth).send(denuncia);
      const segunda = await request(app).post(API('/reports')).set('Authorization', denunciante.auth).send(denuncia);

      expect(segunda.status).toBe(409);
      expect(segunda.body.erro.codigo).toBe('DENUNCIA_JA_ENVIADA');
    });

    it('impede denunciar o próprio conteúdo', async () => {
      const tema = await criarTema(autora.id);

      const res = await request(app).post(API('/reports')).set('Authorization', autora.auth)
        .send({ tipoAlvo: 'theme', alvoId: String(tema._id), motivo: 'spam' });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('NAO_PODE_DENUNCIAR_A_SI');
    });

    it('recusa denúncia sobre alvo inexistente', async () => {
      const res = await request(app).post(API('/reports')).set('Authorization', denunciante.auth)
        .send({ tipoAlvo: 'theme', alvoId: '507f1f77bcf86cd799439011', motivo: 'spam' });

      expect(res.status).toBe(404);
      expect(res.body.erro.mensagem).toContain('Este tema');
    });

    it('recusa motivo fora da lista', async () => {
      const tema = await criarTema(autora.id);
      const res = await request(app).post(API('/reports')).set('Authorization', denunciante.auth)
        .send({ tipoAlvo: 'theme', alvoId: String(tema._id), motivo: 'nao_gostei' });

      expect(res.status).toBe(422);
    });
  });

  describe('fluxo completo: denúncia → remoção', () => {
    it('percorre denunciar, ver na fila, remover e fechar a denúncia', async () => {
      const tema = await criarTema(autora.id, { titulo: 'Tema Plagiado' });

      // 1. Alguém denuncia.
      const denuncia = await request(app).post(API('/reports')).set('Authorization', denunciante.auth)
        .send({ tipoAlvo: 'theme', alvoId: String(tema._id), motivo: 'direitos_autorais', detalhe: 'É de outra pessoa.' });
      expect(denuncia.status).toBe(201);

      // 2. A moderação vê na fila, com o alvo já hidratado.
      const fila = await request(app).get(API('/admin/reports?status=aberto')).set('Authorization', moderador.auth);
      expect(fila.body.dados).toHaveLength(1);
      expect(fila.body.dados[0].alvo.titulo).toBe('Tema Plagiado');
      expect(fila.body.dados[0].denunciante.nome).toBe('Denunciante Teste');

      // 3. A moderação remove o tema.
      const acao = await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth)
        .send({ acao: 'remover', motivo: 'Conteúdo com direitos autorais de terceiros.' });

      expect(acao.status).toBe(200);
      expect(acao.body.dados.status).toBe('removido');
      // 4. A denúncia que apontava para ele fecha junto.
      expect(acao.body.dados.denunciasFechadas).toBe(1);

      // 5. O tema sai do feed e da contagem do autor.
      const feed = await request(app).get(API('/feed?limite=50'));
      expect(feed.body.dados.map((t) => t.id)).not.toContain(String(tema._id));
      expect((await User.findById(autora.id)).stats.temasPublicados).toBe(0);

      // 6. A autora é notificada com o motivo.
      const notificacoes = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);
      expect(notificacoes.body.dados[0].tipo).toBe('tema_rejeitado');
      expect(notificacoes.body.dados[0].mensagem).toContain('direitos autorais');

      // 7. E fica registrado quem fez o quê.
      const log = await AuditLog.findOne({ recurso: 'theme', acao: 'moderou_tema_remover' });
      expect(String(log.atorId)).toBe(moderador.id);
      expect(log.antes.status).toBe('publicado');
      expect(log.depois.status).toBe('removido');

      // 8. A fila de abertas esvazia.
      const filaDepois = await request(app).get(API('/admin/reports?status=aberto')).set('Authorization', moderador.auth);
      expect(filaDepois.body.dados).toHaveLength(0);
    });

    it('exige motivo para rejeitar ou remover', async () => {
      const tema = await criarTema(autora.id);

      const res = await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth).send({ acao: 'remover' });

      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('motivo');
    });

    it('aprova tema pendente e devolve ao feed', async () => {
      const tema = await criarTema(autora.id, { status: 'pendente', publicadoEm: null });

      const res = await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth).send({ acao: 'aprovar' });

      expect(res.status).toBe(200);
      expect(res.body.dados.status).toBe('publicado');
      expect((await User.findById(autora.id)).stats.temasPublicados).toBe(1);

      const notificacoes = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);
      expect(notificacoes.body.dados[0].tipo).toBe('tema_aprovado');
    });

    it('restaura tema removido por engano', async () => {
      const tema = await criarTema(autora.id);
      await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth).send({ acao: 'remover', motivo: 'Engano' });

      const res = await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth).send({ acao: 'restaurar' });

      expect(res.body.dados.status).toBe('publicado');
      const feed = await request(app).get(API('/feed?limite=50'));
      expect(feed.body.dados.map((t) => t.id)).toContain(String(tema._id));
    });

    it('lista a fila de temas pendentes com o autor', async () => {
      await criarTema(autora.id, { status: 'pendente', titulo: 'Aguardando', publicadoEm: null });

      const res = await request(app).get(API('/admin/temas?status=pendente')).set('Authorization', moderador.auth);

      expect(res.body.dados).toHaveLength(1);
      expect(res.body.dados[0].autor.handle).toBeTypeOf('string');
    });
  });

  describe('comentário denunciado', () => {
    it('denuncia, remove pela moderação e fecha a fila', async () => {
      const tema = await criarTema(autora.id);
      const comentario = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', denunciante.auth).send({ corpo: 'Comentário problemático' })
      ).body.dados;

      await request(app).post(API('/reports')).set('Authorization', autora.auth)
        .send({ tipoAlvo: 'comment', alvoId: comentario.id, motivo: 'conteudo_improprio' });

      const remocao = await request(app).delete(API(`/admin/comentarios/${comentario.id}`))
        .set('Authorization', moderador.auth);

      expect(remocao.status).toBe(200);
      expect(remocao.body.dados.denunciasFechadas).toBe(1);

      const lista = await request(app).get(API(`/themes/${tema._id}/comentarios`));
      expect(lista.body.dados[0].removido).toBe(true);
      expect((await Theme.findById(tema._id)).metrics.comentarios).toBe(0);
    });
  });

  describe('status de conta', () => {
    it('suspende a conta e derruba as sessões', async () => {
      const res = await request(app).patch(API(`/admin/usuarios/${autora.id}/status`))
        .set('Authorization', moderador.auth).send({ status: 'suspenso', motivo: 'Spam reiterado.' });

      expect(res.status).toBe(200);
      expect(res.body.dados.status).toBe('suspenso');

      // O token dela para de valer imediatamente.
      const tentativa = await request(app).get(API('/auth/me')).set('Authorization', autora.auth);
      expect(tentativa.status).toBe(403);
    });

    it('não deixa moderar a própria conta', async () => {
      const res = await request(app).patch(API(`/admin/usuarios/${moderador.id}/status`))
        .set('Authorization', moderador.auth).send({ status: 'suspenso', motivo: 'teste' });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('NAO_PODE_MODERAR_A_SI');
    });

    it('moderador não mexe em admin, mas admin mexe', async () => {
      const porModerador = await request(app).patch(API(`/admin/usuarios/${admin.id}/status`))
        .set('Authorization', moderador.auth).send({ status: 'suspenso', motivo: 'teste' });
      expect(porModerador.status).toBe(403);

      const porAdmin = await request(app).patch(API(`/admin/usuarios/${moderador.id}/status`))
        .set('Authorization', admin.auth).send({ status: 'suspenso', motivo: 'teste' });
      expect(porAdmin.status).toBe(200);
    });

    it('exige motivo para suspender', async () => {
      const res = await request(app).patch(API(`/admin/usuarios/${autora.id}/status`))
        .set('Authorization', moderador.auth).send({ status: 'banido' });

      expect(res.status).toBe(422);
    });
  });

  describe('resolver denúncia sem remover conteúdo', () => {
    it('descarta a denúncia improcedente', async () => {
      const tema = await criarTema(autora.id);
      const denuncia = (
        await request(app).post(API('/reports')).set('Authorization', denunciante.auth)
          .send({ tipoAlvo: 'theme', alvoId: String(tema._id), motivo: 'spam' })
      ).body.dados;

      const res = await request(app).patch(API(`/admin/reports/${denuncia.id}`))
        .set('Authorization', moderador.auth)
        .send({ status: 'descartado', resolucao: 'Conteúdo dentro das regras.' });

      expect(res.status).toBe(200);
      expect(res.body.dados.status).toBe('descartado');
      // O tema continua no feed.
      const feed = await request(app).get(API('/feed?limite=50'));
      expect(feed.body.dados.map((t) => t.id)).toContain(String(tema._id));
      expect((await Report.findById(denuncia.id)).resolvidoPor.toString()).toBe(moderador.id);
    });
  });

  describe('métricas e auditoria', () => {
    it('resume o estado da comunidade', async () => {
      await criarTema(autora.id, { titulo: 'Publicado A' });
      await criarTema(autora.id, { titulo: 'Pendente B', status: 'pendente', publicadoEm: null });

      const res = await request(app).get(API('/admin/metricas')).set('Authorization', moderador.auth);

      expect(res.status).toBe(200);
      expect(res.body.dados.temas.publicado).toBe(1);
      expect(res.body.dados.temas.pendente).toBe(1);
      expect(res.body.dados.usuarios.ativo).toBe(4);
      expect(res.body.dados.engajamento).toHaveProperty('downloads');
      expect(res.body.dados.armazenamento).toHaveProperty('megabytes');
      expect(Array.isArray(res.body.dados.maisBaixados)).toBe(true);
    });

    it('mostra quem fez cada ação de moderação', async () => {
      const tema = await criarTema(autora.id);
      await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth).send({ acao: 'remover', motivo: 'Fora das regras.' });

      const res = await request(app).get(API('/admin/auditoria?recurso=theme')).set('Authorization', moderador.auth);

      expect(res.status).toBe(200);
      expect(res.body.dados[0].acao).toBe('moderou_tema_remover');
      expect(res.body.dados[0].ator.handle).toBeTypeOf('string');
      expect(res.body.dados[0].antes.status).toBe('publicado');
    });

    it('filtra a auditoria por recurso específico', async () => {
      const tema = await criarTema(autora.id);
      await request(app).patch(API(`/admin/temas/${tema._id}/moderar`))
        .set('Authorization', moderador.auth).send({ acao: 'remover', motivo: 'Motivo.' });

      const res = await request(app)
        .get(API(`/admin/auditoria?recurso=theme&recursoId=${tema._id}`))
        .set('Authorization', moderador.auth);

      expect(res.body.dados.length).toBeGreaterThan(0);
      expect(res.body.dados.every((l) => l.recursoId === String(tema._id))).toBe(true);
    });
  });
});
