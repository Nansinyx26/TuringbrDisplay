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
import { Comment } from '../src/models/Comment.js';
import { Download } from '../src/models/Download.js';
import { LAYOUT_PADRAO, POSICOES_PADRAO } from '../src/constants/dominio.js';
import { gerarSlug } from '../src/utils/slug.js';

const API = (rota) => `${PREFIXO_API}${rota}`;

const CORES = {
  primary: '#00ff41', secondary: '#008f11', background: '#000803', surface: '#02160a',
  card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px'
};

let autora;
let leitor;
let outro;

async function conta(nome, email, { antiga = true } = {}) {
  const res = await request(app)
    .post(API('/auth/register'))
    .send({ nome, email, senha: 'senhaboa123', aceiteTermos: true });

  const id = res.body.dados.usuario.id;
  const patch = { emailVerificado: true };
  // Conta "antiga" escapa do anti-spam de conta nova. Vai pelo driver cru
  // porque o Mongoose protege `createdAt` do $set quando timestamps está ligado.
  if (antiga) patch.createdAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: patch });

  return { id, nome, auth: `Bearer ${res.body.dados.accessToken}` };
}

async function criarTema(autorId, titulo = 'Tema Social') {
  return Theme.create({
    autorId,
    titulo,
    slug: gerarSlug(titulo),
    categoria: 'Cyberpunk',
    manifest: { customColors: CORES, hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO } },
    fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' },
    status: 'publicado',
    visibilidade: 'publico',
    publicadoEm: new Date()
  });
}

const metricas = async (id) => (await Theme.findById(id)).metrics;

describe('social', () => {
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
    autora = await conta('Autora Social', 'autora@exemplo.com');
    leitor = await conta('Leitor Social', 'leitor@exemplo.com');
    outro = await conta('Outra Pessoa', 'outra@exemplo.com');
  });

  describe('comentários', () => {
    it('comenta e incrementa o contador do tema', async () => {
      const tema = await criarTema(autora.id);

      const res = await request(app)
        .post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth)
        .send({ corpo: 'Que HUD lindo!' });

      expect(res.status).toBe(201);
      expect(res.body.dados.corpo).toBe('Que HUD lindo!');
      expect(res.body.dados.autor.nome).toBe('Leitor Social');
      expect((await metricas(tema._id)).comentarios).toBe(1);
    });

    it('aninha resposta em 1 nível: responder a resposta ancora na raiz', async () => {
      const tema = await criarTema(autora.id);

      const raiz = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: 'Comentário raiz' })
      ).body.dados;

      const resposta = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', autora.auth).send({ corpo: 'Obrigada!', parentId: raiz.id })
      ).body.dados;

      // Responder à resposta não cria um terceiro nível.
      const netinho = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', outro.auth).send({ corpo: 'Concordo', parentId: resposta.id })
      ).body.dados;

      expect(resposta.parentId).toBe(raiz.id);
      expect(netinho.parentId).toBe(raiz.id);

      const lista = await request(app).get(API(`/themes/${tema._id}/comentarios`));
      expect(lista.body.dados).toHaveLength(1);
      expect(lista.body.dados[0].respostas).toHaveLength(2);
    });

    it('edição nos primeiros 15 min não marca "editado"', async () => {
      const tema = await criarTema(autora.id);
      const c = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: 'Testo' })
      ).body.dados;

      const res = await request(app).patch(API(`/comentarios/${c.id}`))
        .set('Authorization', leitor.auth).send({ corpo: 'Texto' });

      expect(res.status).toBe(200);
      expect(res.body.dados.corpo).toBe('Texto');
      expect(res.body.dados.editado).toBe(false);
    });

    it('edição depois de 15 min marca "editado"', async () => {
      const tema = await criarTema(autora.id);
      const c = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: 'Original' })
      ).body.dados;

      await Comment.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(c.id) },
        { $set: { createdAt: new Date(Date.now() - 20 * 60 * 1000) } }
      );

      const res = await request(app).patch(API(`/comentarios/${c.id}`))
        .set('Authorization', leitor.auth).send({ corpo: 'Mudei de ideia' });

      expect(res.body.dados.editado).toBe(true);
    });

    it('não deixa editar comentário de outra pessoa', async () => {
      const tema = await criarTema(autora.id);
      const c = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: 'Meu comentário' })
      ).body.dados;

      const res = await request(app).patch(API(`/comentarios/${c.id}`))
        .set('Authorization', outro.auth).send({ corpo: 'Sequestrei' });

      expect(res.status).toBe(403);
    });

    it('soft delete mostra "comentário removido" e preserva as respostas', async () => {
      const tema = await criarTema(autora.id);
      const raiz = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: 'Vou apagar isto' })
      ).body.dados;
      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', outro.auth).send({ corpo: 'Resposta que fica', parentId: raiz.id });

      await request(app).delete(API(`/comentarios/${raiz.id}`)).set('Authorization', leitor.auth);

      const lista = await request(app).get(API(`/themes/${tema._id}/comentarios`));
      const primeiro = lista.body.dados[0];

      expect(primeiro.removido).toBe(true);
      expect(primeiro.corpo).toBe('Comentário removido.');
      expect(primeiro.autor).toBeNull();
      // A conversa de outra pessoa continua fazendo sentido.
      expect(primeiro.respostas).toHaveLength(1);
      expect(primeiro.respostas[0].corpo).toBe('Resposta que fica');
      expect((await metricas(tema._id)).comentarios).toBe(1);
    });

    it('recusa comentário vazio e acima de 1000 caracteres', async () => {
      const tema = await criarTema(autora.id);

      const vazio = await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: '   ' });
      const enorme = await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: 'x'.repeat(1001) });

      expect(vazio.status).toBe(422);
      expect(enorme.status).toBe(422);
    });

    it('exige login para comentar', async () => {
      const tema = await criarTema(autora.id);
      const res = await request(app).post(API(`/themes/${tema._id}/comentarios`)).send({ corpo: 'oi' });

      expect(res.status).toBe(401);
    });
  });

  describe('reações', () => {
    it('alterna: mandar o mesmo tipo de novo remove', async () => {
      const tema = await criarTema(autora.id);
      const reagir = () =>
        request(app).post(API(`/themes/${tema._id}/reacoes`))
          .set('Authorization', leitor.auth).send({ tipo: 'fire' });

      const primeira = await reagir();
      expect(primeira.body.dados.reagiu).toBe(true);
      expect((await metricas(tema._id)).reacoes).toBe(1);
      expect((await metricas(tema._id)).reacoesPorTipo.fire).toBe(1);

      const segunda = await reagir();
      expect(segunda.body.dados.reagiu).toBe(false);
      expect((await metricas(tema._id)).reacoes).toBe(0);
      expect((await metricas(tema._id)).reacoesPorTipo.fire).toBe(0);
    });

    it('a mesma pessoa pode ter tipos diferentes ao mesmo tempo', async () => {
      const tema = await criarTema(autora.id);

      for (const tipo of ['fire', 'star', 'rocket']) {
        await request(app).post(API(`/themes/${tema._id}/reacoes`))
          .set('Authorization', leitor.auth).send({ tipo });
      }

      const res = await request(app).post(API(`/themes/${tema._id}/reacoes`))
        .set('Authorization', leitor.auth).send({ tipo: 'mind' });

      expect(res.body.dados.minhaReacao.sort()).toEqual(['fire', 'mind', 'rocket', 'star']);
      expect((await metricas(tema._id)).reacoes).toBe(4);
    });

    it('contadores ficam corretos sob 10 alternâncias seguidas', async () => {
      const tema = await criarTema(autora.id);

      for (let i = 0; i < 10; i += 1) {
        await request(app).post(API(`/themes/${tema._id}/reacoes`))
          .set('Authorization', leitor.auth).send({ tipo: 'like' });
      }

      // Par de alternâncias volta ao zero.
      const m = await metricas(tema._id);
      expect(m.reacoes).toBe(0);
      expect(m.reacoesPorTipo.like).toBe(0);
    });

    it('conta reações de pessoas diferentes separadamente', async () => {
      const tema = await criarTema(autora.id);

      await request(app).post(API(`/themes/${tema._id}/reacoes`)).set('Authorization', leitor.auth).send({ tipo: 'fire' });
      await request(app).post(API(`/themes/${tema._id}/reacoes`)).set('Authorization', outro.auth).send({ tipo: 'fire' });

      expect((await metricas(tema._id)).reacoesPorTipo.fire).toBe(2);
      expect((await User.findById(autora.id)).stats.reacoesRecebidas).toBe(2);
    });

    it('DELETE explícito remove e é idempotente', async () => {
      const tema = await criarTema(autora.id);
      await request(app).post(API(`/themes/${tema._id}/reacoes`)).set('Authorization', leitor.auth).send({ tipo: 'star' });

      const primeira = await request(app).delete(API(`/themes/${tema._id}/reacoes/star`)).set('Authorization', leitor.auth);
      const segunda = await request(app).delete(API(`/themes/${tema._id}/reacoes/star`)).set('Authorization', leitor.auth);

      expect(primeira.status).toBe(200);
      expect(segunda.status).toBe(200);
      // A segunda não pode deixar o contador negativo.
      expect((await metricas(tema._id)).reacoes).toBe(0);
    });

    it('recusa tipo de reação inexistente', async () => {
      const tema = await criarTema(autora.id);
      const res = await request(app).post(API(`/themes/${tema._id}/reacoes`))
        .set('Authorization', leitor.auth).send({ tipo: 'palmas' });

      expect(res.status).toBe(422);
    });
  });

  describe('favoritos', () => {
    it('favorita, aparece na lista e desfavorita', async () => {
      const tema = await criarTema(autora.id);

      await request(app).post(API(`/themes/${tema._id}/favoritar`)).set('Authorization', leitor.auth);
      const comFavorito = await request(app).get(API('/users/me/favoritos')).set('Authorization', leitor.auth);
      expect(comFavorito.body.dados).toHaveLength(1);

      await request(app).delete(API(`/themes/${tema._id}/favoritar`)).set('Authorization', leitor.auth);
      const semFavorito = await request(app).get(API('/users/me/favoritos')).set('Authorization', leitor.auth);
      expect(semFavorito.body.dados).toHaveLength(0);
    });

    it('favoritar duas vezes não duplica', async () => {
      const tema = await criarTema(autora.id);

      await request(app).post(API(`/themes/${tema._id}/favoritar`)).set('Authorization', leitor.auth);
      const segunda = await request(app).post(API(`/themes/${tema._id}/favoritar`)).set('Authorization', leitor.auth);

      expect(segunda.status).toBe(200);
      const lista = await request(app).get(API('/users/me/favoritos')).set('Authorization', leitor.auth);
      expect(lista.body.dados).toHaveLength(1);
    });
  });

  describe('downloads', () => {
    it('conta 1 vez em duas chamadas seguidas do mesmo usuário', async () => {
      const tema = await criarTema(autora.id);
      const baixar = () =>
        request(app).get(API(`/themes/${tema._id}/download?formato=json`)).set('Authorization', leitor.auth);

      await baixar();
      await baixar();
      await baixar();

      expect((await metricas(tema._id)).downloads).toBe(1);
      expect(await Download.countDocuments({ themeId: tema._id })).toBe(1);
    });

    it('conta de novo quando a janela de 24h passou', async () => {
      const tema = await criarTema(autora.id);
      await request(app).get(API(`/themes/${tema._id}/download?formato=json`)).set('Authorization', leitor.auth);

      await Download.collection.updateMany(
        { themeId: tema._id },
        { $set: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } }
      );

      await request(app).get(API(`/themes/${tema._id}/download?formato=json`)).set('Authorization', leitor.auth);

      expect((await metricas(tema._id)).downloads).toBe(2);
    });

    it('pessoas diferentes contam separado', async () => {
      const tema = await criarTema(autora.id);

      await request(app).get(API(`/themes/${tema._id}/download?formato=json`)).set('Authorization', leitor.auth);
      await request(app).get(API(`/themes/${tema._id}/download?formato=json`)).set('Authorization', outro.auth);

      expect((await metricas(tema._id)).downloads).toBe(2);
    });

    it('o autor baixando o próprio tema não conta', async () => {
      const tema = await criarTema(autora.id);
      await request(app).get(API(`/themes/${tema._id}/download?formato=json`)).set('Authorization', autora.auth);

      expect((await metricas(tema._id)).downloads).toBe(0);
    });

    it('anônimo conta pelo hash do IP, e o IP não vai em claro para o banco', async () => {
      const tema = await criarTema(autora.id);

      await request(app).get(API(`/themes/${tema._id}/download?formato=json`));
      await request(app).get(API(`/themes/${tema._id}/download?formato=json`));

      expect((await metricas(tema._id)).downloads).toBe(1);

      const registro = await Download.findOne({ themeId: tema._id });
      expect(registro.userId).toBeNull();
      expect(registro.ipHash).toMatch(/^[a-f0-9]{64}$/);
      expect(registro.ipHash).not.toContain('127.0.0.1');
    });
  });

  describe('notificações', () => {
    it('avisa o autor do tema quando alguém comenta', async () => {
      const tema = await criarTema(autora.id, 'Meu Tema Bonito');
      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: 'Muito bom' });

      const res = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);

      expect(res.body.dados).toHaveLength(1);
      expect(res.body.dados[0].tipo).toBe('comentario');
      expect(res.body.dados[0].mensagem).toBe('Leitor Social comentou em "Meu Tema Bonito".');
      expect(res.body.dados[0].lida).toBe(false);
    });

    it('NÃO avisa quem comentou no próprio tema', async () => {
      const tema = await criarTema(autora.id);
      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', autora.auth).send({ corpo: 'Comentando o meu' });

      const res = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);
      expect(res.body.dados).toHaveLength(0);
    });

    it('avisa o autor do comentário quando alguém responde', async () => {
      const tema = await criarTema(autora.id);
      const raiz = (
        await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: 'Pergunta' })
      ).body.dados;

      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', outro.auth).send({ corpo: 'Resposta', parentId: raiz.id });

      const res = await request(app).get(API('/notificacoes')).set('Authorization', leitor.auth);
      expect(res.body.dados[0].tipo).toBe('resposta');
      expect(res.body.dados[0].mensagem).toContain('respondeu seu comentário');
    });

    it('agrupa reações em "Fulano e mais N reagiram"', async () => {
      const tema = await criarTema(autora.id, 'Tema Popular');

      await request(app).post(API(`/themes/${tema._id}/reacoes`)).set('Authorization', leitor.auth).send({ tipo: 'fire' });
      await request(app).post(API(`/themes/${tema._id}/reacoes`)).set('Authorization', outro.auth).send({ tipo: 'star' });

      const res = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);

      // Uma notificação só, não duas.
      expect(res.body.dados).toHaveLength(1);
      expect(res.body.dados[0].mensagem).toBe('Outra Pessoa e mais 1 reagiram a "Tema Popular".');
    });

    it('notifica menção por @handle', async () => {
      const tema = await criarTema(autora.id);
      const alvo = await User.findById(outro.id);

      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: `Olha isso @${alvo.handle}` });

      const res = await request(app).get(API('/notificacoes')).set('Authorization', outro.auth);
      expect(res.body.dados[0].tipo).toBe('mencao');
      expect(res.body.dados[0].mensagem).toContain('mencionou você');
    });

    it('menção ao autor do tema não duplica notificação', async () => {
      const tema = await criarTema(autora.id);
      const dona = await User.findById(autora.id);

      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: `Parabéns @${dona.handle}` });

      const res = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);
      expect(res.body.dados).toHaveLength(1);
      expect(res.body.dados[0].tipo).toBe('comentario');
    });

    it('marca uma como lida e depois todas', async () => {
      const tema = await criarTema(autora.id);
      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: 'Um' });
      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', outro.auth).send({ corpo: 'Dois' });

      const lista = await request(app).get(API('/notificacoes')).set('Authorization', autora.auth);
      expect(lista.body.meta.total).toBe(2);

      await request(app).patch(API(`/notificacoes/${lista.body.dados[0].id}/lida`)).set('Authorization', autora.auth);
      const parcial = await request(app).get(API('/notificacoes?naoLidas=true')).set('Authorization', autora.auth);
      expect(parcial.body.dados).toHaveLength(1);

      await request(app).patch(API('/notificacoes/lidas')).set('Authorization', autora.auth);
      const zerado = await request(app).get(API('/notificacoes?naoLidas=true')).set('Authorization', autora.auth);
      expect(zerado.body.dados).toHaveLength(0);
    });

    it('não deixa marcar notificação de outra pessoa', async () => {
      const tema = await criarTema(autora.id);
      await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', leitor.auth).send({ corpo: 'Oi' });

      const daAutora = (await request(app).get(API('/notificacoes')).set('Authorization', autora.auth)).body.dados[0];
      const res = await request(app).patch(API(`/notificacoes/${daAutora.id}/lida`)).set('Authorization', outro.auth);

      expect(res.status).toBe(404);
    });
  });

  describe('anti-spam', () => {
    it('limita conta nova a 10 comentários por dia', async () => {
      const tema = await criarTema(autora.id);
      const novato = await conta('Novato Silva', 'novato@exemplo.com', { antiga: false });

      for (let i = 0; i < 10; i += 1) {
        const res = await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', novato.auth).send({ corpo: `Comentário ${i}` });
        expect(res.status).toBe(201);
      }

      const excedente = await request(app).post(API(`/themes/${tema._id}/comentarios`))
        .set('Authorization', novato.auth).send({ corpo: 'Mais um' });

      expect(excedente.status).toBe(429);
      expect(excedente.body.erro.codigo).toBe('LIMITE_DIARIO_DE_COMENTARIOS');
    });

    it('conta antiga e verificada não bate no limite', async () => {
      const tema = await criarTema(autora.id);

      for (let i = 0; i < 12; i += 1) {
        const res = await request(app).post(API(`/themes/${tema._id}/comentarios`))
          .set('Authorization', leitor.auth).send({ corpo: `Comentário ${i}` });
        expect(res.status).toBe(201);
      }
    });
  });

  describe('feed reflete a interação', () => {
    it('reagir sobe o tema em "populares" e aparece como minhaReacao', async () => {
      const semReacao = await criarTema(autora.id, 'Tema Parado');
      const comReacao = await criarTema(autora.id, 'Tema Quente');

      await request(app).post(API(`/themes/${comReacao._id}/reacoes`))
        .set('Authorization', leitor.auth).send({ tipo: 'fire' });

      const res = await request(app).get(API('/feed?ordenar=populares&limite=10'))
        .set('Authorization', leitor.auth);

      expect(res.body.dados[0].id).toBe(String(comReacao._id));
      expect(res.body.dados[0].minhaReacao).toEqual(['fire']);
      expect(res.body.dados[1].id).toBe(String(semReacao._id));
      expect(res.body.dados[1].minhaReacao).toBeNull();
    });
  });
});
