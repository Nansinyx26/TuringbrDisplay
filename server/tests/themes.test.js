import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } from './helpers/db.js';
import { criarStorageFalso } from './helpers/storageFalso.js';
import { usarStorage, limparStorage } from '../src/services/storage/index.js';
import { TODOS_OS_MODELS } from '../src/models/index.js';
import { User } from '../src/models/User.js';
import { Theme } from '../src/models/Theme.js';
import { Asset } from '../src/models/Asset.js';
import { LAYOUT_PADRAO, POSICOES_PADRAO } from '../src/constants/dominio.js';
import { tipoRealDoArquivo } from '../src/middleware/upload.js';

const API = (rota) => `${PREFIXO_API}${rota}`;
let storage;

const CORES = {
  primary: '#00ff41',
  secondary: '#008f11',
  background: '#000803',
  surface: '#02160a',
  card: '#04220f',
  text: '#c8ffd8',
  border: '#00b52e',
  radius: '10px'
};

const MANIFEST = {
  customColors: CORES,
  hud: { style: 'cyber', layout: LAYOUT_PADRAO, posicoes: POSICOES_PADRAO, autoSync: true }
};

const TEMA_NATIVO = {
  titulo: 'Matrix na Telinha',
  descricao: 'HUD cyber sobre a chuva de código.',
  categoria: 'Cyberpunk',
  tags: ['matrix', 'verde'],
  manifest: MANIFEST,
  fundo: { origem: 'nativo', sceneId: 'matrix-rain', formato: 'gif' }
};

async function conta({ email = 'autora@exemplo.com', nome = 'Autora Teste', verificado = true } = {}) {
  const res = await request(app)
    .post(API('/auth/register'))
    .send({ nome, email, senha: 'senhaboa123', aceiteTermos: true });

  if (verificado) {
    await User.updateOne({ _id: res.body.dados.usuario.id }, { $set: { emailVerificado: true } });
  }
  return { id: res.body.dados.usuario.id, auth: `Bearer ${res.body.dados.accessToken}` };
}

const publicar = (auth, corpo = TEMA_NATIVO) =>
  request(app).post(API('/themes')).set('Authorization', auth).send(corpo);

describe('temas', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    for (const M of TODOS_OS_MODELS) await M.syncIndexes();
  });

  afterAll(async () => {
    limparStorage();
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
    storage = criarStorageFalso();
    usarStorage(storage);
  });

  describe('publicação com cena nativa', () => {
    it('cria o tema publicado com os 50 widgets preservados', async () => {
      const eu = await conta();
      const res = await publicar(eu.auth);

      expect(res.status).toBe(201);
      expect(res.body.dados.slug).toMatch(/^matrix-na-telinha-[a-z0-9]{4}$/);
      expect(res.body.dados.status).toBe('publicado');
      expect(Object.keys(res.body.dados.manifest.hud.layout)).toHaveLength(50);
      expect(res.body.dados.manifest.hud.posicoes.cpu).toEqual({ x: 25, y: 70 });
      expect(res.body.dados.fundo).toMatchObject({ origem: 'nativo', sceneId: 'matrix-rain' });
    });

    it('conta o tema nas estatísticas do autor', async () => {
      const eu = await conta();
      await publicar(eu.auth);

      const u = await User.findById(eu.id);
      expect(u.stats.temasPublicados).toBe(1);
    });

    it('salva como rascunho quando publicar=false', async () => {
      const eu = await conta();
      const res = await publicar(eu.auth, { ...TEMA_NATIVO, publicar: false });

      expect(res.status).toBe(201);
      expect(res.body.dados.status).toBe('rascunho');
      expect(res.body.dados.publicadoEm).toBeNull();
    });

    it('recusa publicar sem e-mail verificado, mas aceita rascunho', async () => {
      const eu = await conta({ verificado: false });

      const publicado = await publicar(eu.auth);
      expect(publicado.status).toBe(403);
      expect(publicado.body.erro.codigo).toBe('EMAIL_NAO_VERIFICADO');

      const rascunho = await publicar(eu.auth, { ...TEMA_NATIVO, publicar: false });
      expect(rascunho.status).toBe(201);
    });

    it('completa o layout com o padrão do painel quando o manifest não manda', async () => {
      const eu = await conta();
      // Sem `layout` nem `posicoes`: um tema sem HUD nenhum seria inútil.
      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        manifest: { customColors: CORES, hud: { style: 'cyber' } }
      });

      expect(res.status).toBe(201);
      expect(Object.keys(res.body.dados.manifest.hud.layout)).toHaveLength(50);
      expect(Object.values(res.body.dados.manifest.hud.layout).filter(Boolean)).toHaveLength(9);
      expect(res.body.dados.manifest.hud.posicoes.cpu).toEqual({ x: 25, y: 70 });
    });

    it('recusa cena nativa inexistente', async () => {
      const eu = await conta();
      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'nativo', sceneId: 'cena-que-nao-existe', formato: 'gif' }
      });

      expect(res.status).toBe(422);
    });

    it('recusa cor fora do formato hex', async () => {
      const eu = await conta();
      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        manifest: { ...MANIFEST, customColors: { ...CORES, primary: 'verde' } }
      });

      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).toContain('#rrggbb');
    });
  });

  describe('upload direto e mídia própria', () => {
    it('assina o upload com public_id do servidor e limite embutido', async () => {
      const eu = await conta();

      const res = await request(app)
        .post(API('/uploads/assinar'))
        .set('Authorization', eu.auth)
        .send({ tipo: 'gif', papel: 'midia' });

      expect(res.status).toBe(200);
      expect(res.body.dados.chave).toContain(eu.id);
      expect(res.body.dados.bytesMaximos).toBe(25 * 1024 * 1024);
      expect(res.body.dados.expiraEm).toBeTypeOf('string');
    });

    it('recusa assinar formato que a telinha não aceita', async () => {
      const eu = await conta();
      const res = await request(app)
        .post(API('/uploads/assinar'))
        .set('Authorization', eu.auth)
        .send({ tipo: 'avi' });

      expect(res.status).toBe(422);
    });

    it('publica com GIF próprio e devolve as URLs da mídia', async () => {
      const eu = await conta();
      const credencial = (
        await request(app).post(API('/uploads/assinar')).set('Authorization', eu.auth).send({ tipo: 'gif' })
      ).body.dados;

      // O browser posta direto no storage; a API só recebe a chave.
      storage.simularUploadDoBrowser(credencial.chave);

      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'upload', formato: 'gif', assetRef: credencial.chave }
      });

      expect(res.status).toBe(201);
      expect(res.body.dados.midia.url).toContain(credencial.chave);
      expect(res.body.dados.midia.url480).toContain('c_fill,w_480,h_320');
      expect(res.body.dados.midia.avisos).toEqual([]);
    });

    it('NÃO confia na chave que o cliente inventa', async () => {
      const eu = await conta();

      // Chave bem formada e do próprio dono, mas sem objeto no storage:
      // a recusa vem do provedor, não da validação de formato.
      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'upload', formato: 'gif', assetRef: `auravision/${eu.id}/nao-existe` }
      });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('UPLOAD_NAO_ENCONTRADO');
    });

    it('não deixa registrar como sua a mídia enviada por outra pessoa', async () => {
      const dona = await conta({ email: 'dona@exemplo.com', nome: 'Dona da Midia' });
      const intrusa = await conta({ email: 'intrusa@exemplo.com', nome: 'Intrusa' });

      const credencial = (
        await request(app).post(API('/uploads/assinar')).set('Authorization', dona.auth).send({ tipo: 'gif' })
      ).body.dados;
      storage.simularUploadDoBrowser(credencial.chave);

      const res = await publicar(intrusa.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'upload', formato: 'gif', assetRef: credencial.chave }
      });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('CHAVE_DE_UPLOAD_INVALIDA');
      // E o arquivo da dona continua no storage: a recusa acontece ANTES de
      // qualquer chamada de remover() no provedor.
      expect(storage.objetos.has(credencial.chave)).toBe(true);
      expect(await Asset.countDocuments()).toBe(0);
    });

    it('recusa chave com travessia de caminho', async () => {
      const eu = await conta();

      for (const assetRef of [
        `auravision/${eu.id}/../../../../etc/passwd`,
        `../../${eu.id}/fuga`,
        `auravision/${eu.id}/x?rm=1`,
        `/etc/${eu.id}/passwd`
      ]) {
        const res = await publicar(eu.auth, {
          ...TEMA_NATIVO,
          fundo: { origem: 'upload', formato: 'gif', assetRef }
        });

        expect(res.status).toBe(422);
        expect(res.body.erro.codigo).toBe('CHAVE_DE_UPLOAD_INVALIDA');
      }
    });

    it('marca aviso em vez de rejeitar quando a resolução não é 480x320', async () => {
      const eu = await conta();
      const credencial = (
        await request(app).post(API('/uploads/assinar')).set('Authorization', eu.auth).send({ tipo: 'gif' })
      ).body.dados;
      storage.simularUploadDoBrowser(credencial.chave, { largura: 1920, altura: 1080 });

      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'upload', formato: 'gif', assetRef: credencial.chave }
      });

      expect(res.status).toBe(201);
      expect(res.body.dados.midia.avisos).toContain('resolucao_divergente');
      // A entrega continua saindo em 480x320 por transformação do CDN.
      expect(res.body.dados.midia.url480).toContain('w_480,h_320');
    });

    it('recusa arquivo acima do limite de 25 MB', async () => {
      const eu = await conta();
      const credencial = (
        await request(app).post(API('/uploads/assinar')).set('Authorization', eu.auth).send({ tipo: 'gif' })
      ).body.dados;
      storage.simularUploadDoBrowser(credencial.chave, { bytes: 30 * 1024 * 1024 });

      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'upload', formato: 'gif', assetRef: credencial.chave }
      });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('ARQUIVO_MUITO_GRANDE');
    });

    it('recusa vídeo com mais de 30s', async () => {
      const eu = await conta();
      const credencial = (
        await request(app).post(API('/uploads/assinar')).set('Authorization', eu.auth).send({ tipo: 'mp4' })
      ).body.dados;
      storage.simularUploadDoBrowser(credencial.chave, { mime: 'video/mp4', duracaoMs: 45_000 });

      const res = await publicar(eu.auth, {
        ...TEMA_NATIVO,
        fundo: { origem: 'upload', formato: 'mp4', assetRef: credencial.chave }
      });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('VIDEO_MUITO_LONGO');
    });

    it('reaproveita o asset quando o mesmo arquivo é enviado duas vezes', async () => {
      const eu = await conta();
      const chaves = [];
      for (let i = 0; i < 2; i += 1) {
        const c = (
          await request(app).post(API('/uploads/assinar')).set('Authorization', eu.auth).send({ tipo: 'gif' })
        ).body.dados;
        // Mesmo conteúdo ⇒ mesmo hash.
        storage.simularUploadDoBrowser(c.chave, { hash: 'hash-identico' });
        chaves.push(c.chave);
      }

      await publicar(eu.auth, { ...TEMA_NATIVO, fundo: { origem: 'upload', formato: 'gif', assetRef: chaves[0] } });
      await publicar(eu.auth, {
        ...TEMA_NATIVO,
        titulo: 'Segundo Tema',
        fundo: { origem: 'upload', formato: 'gif', assetRef: chaves[1] }
      });

      const assets = await Asset.find();
      expect(assets).toHaveLength(1);
      expect(assets[0].usadoPor).toBe(2);
    });
  });

  describe('validação por magic bytes (fallback multipart)', () => {
    it('vê um .exe disfarçado de .gif pelo conteúdo, não pela extensão', async () => {
      // MZ = cabeçalho de executável do Windows.
      const executavel = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(2048, 0x00)]);
      expect(await tipoRealDoArquivo(executavel)).not.toBe('image/gif');

      const gifDeVerdade = Buffer.concat([
        Buffer.from('GIF89a'),
        Buffer.from([0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00])
      ]);
      expect(await tipoRealDoArquivo(gifDeVerdade)).toBe('image/gif');
    });
  });

  describe('import do JSON do painel', () => {
    it('aceita a config exportada pelo painel sem remontar nada', async () => {
      const eu = await conta();

      const res = await request(app)
        .post(API('/themes/import'))
        .set('Authorization', eu.auth)
        .send({
          titulo: 'Meu Setup Atual',
          categoria: 'Cyberpunk',
          config: {
            theme: 'matrix',
            customColors: CORES,
            // O painel usa id composto para os formatos não-GIF.
            video: { id: 'deep-space-mp4', opacity: 0.5, fit: 'contain', type: 'mp4' },
            hud: { style: 'neon', layout: LAYOUT_PADRAO, autoSync: false },
            favorites: ['cyber-city'],
            history: [{ theme: 'x', timestamp: 1 }]
          }
        });

      expect(res.status).toBe(201);
      expect(res.body.dados.fundo).toMatchObject({ origem: 'nativo', sceneId: 'deep-space', formato: 'mp4' });
      expect(res.body.dados.manifest.hud.style).toBe('neon');
      expect(res.body.dados.manifest.video.opacity).toBe(0.5);
      expect(res.body.dados.manifest.video.fit).toBe('contain');
      // Dado pessoal não vaza para o tema público.
      expect(JSON.stringify(res.body.dados.manifest)).not.toContain('favorites');
    });

    it('explica que fundo do IndexedDB não dá para importar', async () => {
      const eu = await conta();

      const res = await request(app)
        .post(API('/themes/import'))
        .set('Authorization', eu.auth)
        .send({
          titulo: 'Tema com Upload Local',
          categoria: 'Abstrato',
          config: {
            customColors: CORES,
            video: { id: 'upload-1699999-abc', isCustom: true, type: 'mp4' },
            hud: { style: 'cyber', layout: LAYOUT_PADRAO }
          }
        });

      expect(res.status).toBe(422);
      expect(res.body.erro.codigo).toBe('FUNDO_LOCAL_NAO_IMPORTAVEL');
      expect(res.body.erro.mensagem).toContain('Publicar na comunidade');
    });

    it('sugere a categoria da cena quando não vem no corpo', async () => {
      const eu = await conta();

      const res = await request(app)
        .post(API('/themes/import'))
        .set('Authorization', eu.auth)
        .send({
          titulo: 'Sem Categoria Escolhida',
          config: {
            customColors: CORES,
            video: { id: 'lofi-rain' },
            hud: { style: 'minimal', layout: LAYOUT_PADRAO }
          }
        });

      expect(res.status).toBe(201);
      expect(res.body.dados.categoria).toBe('Relaxamento');
    });
  });

  describe('detalhe, edição e autoria', () => {
    it('acha o tema por id e por slug', async () => {
      const eu = await conta();
      const criado = (await publicar(eu.auth)).body.dados;

      const porId = await request(app).get(API(`/themes/${criado.id}`));
      const porSlug = await request(app).get(API(`/themes/${criado.slug}`));

      expect(porId.status).toBe(200);
      expect(porSlug.status).toBe(200);
      expect(porSlug.body.dados.id).toBe(criado.id);
    });

    it('usuário A não consegue editar tema do usuário B', async () => {
      const a = await conta({ email: 'a@exemplo.com', nome: 'Pessoa A' });
      const b = await conta({ email: 'b@exemplo.com', nome: 'Pessoa B' });
      const tema = (await publicar(a.auth)).body.dados;

      const editar = await request(app)
        .patch(API(`/themes/${tema.id}`))
        .set('Authorization', b.auth)
        .send({ titulo: 'Roubei seu tema' });
      const apagar = await request(app).delete(API(`/themes/${tema.id}`)).set('Authorization', b.auth);

      expect(editar.status).toBe(403);
      expect(editar.body.erro.codigo).toBe('SEM_PERMISSAO');
      expect(apagar.status).toBe(403);
    });

    it('esconde rascunho de terceiros como 404, não como 403', async () => {
      const a = await conta({ email: 'a@exemplo.com', nome: 'Pessoa A' });
      const b = await conta({ email: 'b@exemplo.com', nome: 'Pessoa B' });
      const rascunho = (await publicar(a.auth, { ...TEMA_NATIVO, publicar: false })).body.dados;

      const anonimo = await request(app).get(API(`/themes/${rascunho.id}`));
      const outro = await request(app).get(API(`/themes/${rascunho.id}`)).set('Authorization', b.auth);
      const dono = await request(app).get(API(`/themes/${rascunho.id}`)).set('Authorization', a.auth);

      expect(anonimo.status).toBe(404);
      expect(outro.status).toBe(404);
      expect(dono.status).toBe(200);
    });

    it('o autor edita título, tags e manifest', async () => {
      const eu = await conta();
      const tema = (await publicar(eu.auth)).body.dados;

      const res = await request(app)
        .patch(API(`/themes/${tema.id}`))
        .set('Authorization', eu.auth)
        .send({ titulo: 'Matrix Reloaded', tags: ['MATRIX', 'Verde', 'matrix'] });

      expect(res.status).toBe(200);
      expect(res.body.dados.titulo).toBe('Matrix Reloaded');
      // Tags normalizadas e sem repetição.
      expect(res.body.dados.tags).toEqual(['matrix', 'verde']);
      // Slug não muda: link compartilhado não pode quebrar.
      expect(res.body.dados.slug).toBe(tema.slug);
    });

    it('publica um rascunho e desconta ao remover', async () => {
      const eu = await conta();
      const rascunho = (await publicar(eu.auth, { ...TEMA_NATIVO, publicar: false })).body.dados;

      const publicado = await request(app)
        .patch(API(`/themes/${rascunho.id}/publish`))
        .set('Authorization', eu.auth);
      expect(publicado.status).toBe(200);
      expect(publicado.body.dados.status).toBe('publicado');
      expect((await User.findById(eu.id)).stats.temasPublicados).toBe(1);

      const removido = await request(app)
        .delete(API(`/themes/${rascunho.id}`))
        .set('Authorization', eu.auth);
      expect(removido.status).toBe(200);
      expect((await User.findById(eu.id)).stats.temasPublicados).toBe(0);
      expect((await request(app).get(API(`/themes/${rascunho.id}`))).status).toBe(404);
    });

    it('soft delete: o documento continua no banco', async () => {
      const eu = await conta();
      const tema = (await publicar(eu.auth)).body.dados;
      await request(app).delete(API(`/themes/${tema.id}`)).set('Authorization', eu.auth);

      const doc = await Theme.findById(tema.id);
      expect(doc).not.toBeNull();
      expect(doc.deletedAt).toBeInstanceOf(Date);
      expect(doc.status).toBe('removido');
    });

    it('devolve o asset ao storage quando o último tema que o usava sai', async () => {
      const eu = await conta();
      const credencial = (
        await request(app).post(API('/uploads/assinar')).set('Authorization', eu.auth).send({ tipo: 'gif' })
      ).body.dados;
      storage.simularUploadDoBrowser(credencial.chave);

      const tema = (
        await publicar(eu.auth, {
          ...TEMA_NATIVO,
          fundo: { origem: 'upload', formato: 'gif', assetRef: credencial.chave }
        })
      ).body.dados;

      expect(storage.objetos.has(credencial.chave)).toBe(true);
      await request(app).delete(API(`/themes/${tema.id}`)).set('Authorization', eu.auth);

      expect(await Asset.countDocuments()).toBe(0);
      expect(storage.objetos.has(credencial.chave)).toBe(false);
    });
  });

  describe('download', () => {
    it('devolve o manifest em JSON compatível com o import do painel', async () => {
      const eu = await conta();
      const tema = (await publicar(eu.auth)).body.dados;

      const res = await request(app).get(API(`/themes/${tema.id}/download?formato=json`));

      expect(res.status).toBe(200);
      expect(res.headers['content-disposition']).toContain(`${tema.slug}.json`);
      expect(res.body.formato).toBe('auravision-theme');
      expect(res.body.dispositivo.resolucao).toBe('480×320');
      expect(res.body.fundo).toMatchObject({ origem: 'nativo', sceneId: 'matrix-rain', arquivo: null });
      // O visual inteiro viaja junto: é isto que faz o tema ficar idêntico.
      expect(Object.keys(res.body.manifest.hud.layout)).toHaveLength(50);
      expect(res.body.manifest.hud.posicoes.cpu).toEqual({ x: 25, y: 70 });
    });

    it('empacota o .avtheme como ZIP', async () => {
      const eu = await conta();
      const tema = (await publicar(eu.auth)).body.dados;

      const res = await request(app)
        .get(API(`/themes/${tema.id}/download`))
        .buffer()
        .parse((r, cb) => {
          const pedacos = [];
          r.on('data', (c) => pedacos.push(c));
          r.on('end', () => cb(null, Buffer.concat(pedacos)));
        });

      expect(res.status).toBe(200);
      expect(res.headers['content-disposition']).toContain(`${tema.slug}.avtheme`);
      // Assinatura de arquivo ZIP.
      expect(res.body.subarray(0, 2).toString()).toBe('PK');
    });
  });

  describe('relacionados', () => {
    it('traz temas da mesma categoria sem repetir o próprio', async () => {
      const eu = await conta();
      const base = (await publicar(eu.auth)).body.dados;
      await publicar(eu.auth, { ...TEMA_NATIVO, titulo: 'Outro Cyberpunk' });
      await publicar(eu.auth, { ...TEMA_NATIVO, titulo: 'Terceiro Cyber' });

      const res = await request(app).get(API(`/themes/${base.id}/relacionados`));

      expect(res.status).toBe(200);
      expect(res.body.dados).toHaveLength(2);
      expect(res.body.dados.map((t) => t.id)).not.toContain(base.id);
    });
  });
});
