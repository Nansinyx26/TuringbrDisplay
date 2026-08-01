import mongoose from 'mongoose';
// archiver 8 não exporta mais a função-fábrica `archiver('zip', …)`: são
// classes nomeadas. Importar a classe evita o problema de interop do default
// de módulo CJS e funciona igual no Node e sob o Vitest.
import { ZipArchive } from 'archiver';

import { Theme } from '../models/Theme.js';
import { User } from '../models/User.js';
import { Asset } from '../models/Asset.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder, responderLista } from '../utils/resposta.js';
import { ipDaRequisicao, ipHash, hashUserAgent } from '../utils/ipHash.js';
import { auditar } from '../services/authService.js';
import { registrarDownload } from '../services/socialService.js';
import {
  assinarUpload,
  confirmarERegistrar,
  liberarAsset,
  carregarAssets,
  urlsDoAsset
} from '../services/mediaService.js';
import {
  manifestDoPainel,
  categoriaSugerida,
  statusAoPublicar,
  slugUnico,
  normalizarTags,
  contabilizarTags,
  registrarVisualizacao,
  flushVisualizacoes,
  temaParaCard,
  temaParaDetalhe,
  recalcularHotScore,
  exigirAutoria
} from '../services/themeService.js';
import { CENAS_NATIVAS_POR_ID, RESOLUCAO_TURZX } from '../constants/dominio.js';

// --- POST /uploads/assinar --------------------------------------------------
// O arquivo NUNCA passa pela API: o browser posta direto no storage com esta
// credencial. É o que faz o mesmo código funcionar no Vercel, onde o corpo da
// requisição é cortado em 4,5 MB pela infraestrutura.
export const assinar = asyncHandler(async (req, res) => {
  if (!req.usuario.emailVerificado) {
    throw new ApiError(
      403,
      'EMAIL_NAO_VERIFICADO',
      'Confirme seu e-mail para enviar arquivos.'
    );
  }

  const credencial = assinarUpload({
    ownerId: String(req.usuario._id),
    tipo: req.body.tipo,
    papel: req.body.papel
  });

  return responder(res, credencial);
});

// --- criação ----------------------------------------------------------------
async function registrarFundo({ fundo, capaRef, ownerId }) {
  let assetId = null;
  let capaAssetId = null;

  if (fundo.origem === 'upload') {
    const asset = await confirmarERegistrar({
      ownerId,
      chave: fundo.assetRef,
      tipo: fundo.formato === 'jpg' ? 'imagem' : fundo.formato,
      papel: 'midia'
    });
    assetId = asset._id;
  }

  if (capaRef) {
    const capa = await confirmarERegistrar({ ownerId, chave: capaRef, tipo: 'imagem', papel: 'capa' });
    capaAssetId = capa._id;
  }

  return { assetId, capaAssetId };
}

export const criar = asyncHandler(async (req, res) => {
  const dados = req.body;
  const ownerId = String(req.usuario._id);

  if (dados.publicar && !req.usuario.emailVerificado) {
    throw new ApiError(
      403,
      'EMAIL_NAO_VERIFICADO',
      'Confirme seu e-mail para publicar. Você pode salvar como rascunho enquanto isso.'
    );
  }

  const { assetId, capaAssetId } = await registrarFundo({
    fundo: dados.fundo,
    capaRef: dados.capaRef,
    ownerId
  });

  const tags = normalizarTags(dados.tags);
  const publicando = dados.publicar;
  const status = publicando ? statusAoPublicar() : 'rascunho';

  const tema = new Theme({
    autorId: req.usuario._id,
    titulo: dados.titulo,
    slug: await slugUnico(dados.titulo),
    descricao: dados.descricao,
    categoria: dados.categoria,
    tags,
    manifest: dados.manifest,
    fundo: {
      origem: dados.fundo.origem,
      sceneId: dados.fundo.sceneId ?? null,
      formato: dados.fundo.formato,
      assetId
    },
    capaAssetId,
    resolucao: RESOLUCAO_TURZX,
    status,
    visibilidade: dados.visibilidade,
    licenca: dados.licenca,
    publicadoEm: status === 'publicado' ? new Date() : null
  });

  recalcularHotScore(tema);
  await tema.save();

  if (status === 'publicado') {
    await User.updateOne({ _id: req.usuario._id }, { $inc: { 'stats.temasPublicados': 1 } });
    await contabilizarTags(tags, 1);
  }

  await auditar({
    atorId: req.usuario._id,
    acao: 'publicou_tema',
    recurso: 'theme',
    recursoId: tema._id,
    depois: { status, titulo: tema.titulo },
    ipHash: ipHash(ipDaRequisicao(req))
  });

  return responder(res, await temaParaDetalhe(tema, { autor: req.usuario }), { status: 201 });
});

// --- import do JSON do painel ----------------------------------------------
export const importar = asyncHandler(async (req, res) => {
  const { config, ...meta } = req.body;
  const { manifest, fundo, cenaNativa } = manifestDoPainel(config);

  // Fundo enviado pela pessoa vive no IndexedDB do navegador dela — a API não
  // tem como buscar. Precisa passar pelo fluxo de upload.
  if (!cenaNativa) {
    throw ApiError.invalido(
      'FUNDO_LOCAL_NAO_IMPORTAVEL',
      'Este tema usa um fundo enviado por você, que fica só no seu navegador. Publique por "Publicar na comunidade" para enviar o arquivo junto.'
    );
  }

  if (meta.publicar && !req.usuario.emailVerificado) {
    throw new ApiError(403, 'EMAIL_NAO_VERIFICADO', 'Confirme seu e-mail para publicar.');
  }

  const tags = normalizarTags(meta.tags);
  const status = meta.publicar ? statusAoPublicar() : 'rascunho';

  const tema = new Theme({
    autorId: req.usuario._id,
    titulo: meta.titulo,
    slug: await slugUnico(meta.titulo),
    descricao: meta.descricao,
    categoria: meta.categoria ?? categoriaSugerida(fundo.sceneId),
    tags,
    manifest,
    fundo,
    resolucao: RESOLUCAO_TURZX,
    status,
    visibilidade: meta.visibilidade,
    licenca: meta.licenca,
    publicadoEm: status === 'publicado' ? new Date() : null
  });

  recalcularHotScore(tema);
  await tema.save();

  if (status === 'publicado') {
    await User.updateOne({ _id: req.usuario._id }, { $inc: { 'stats.temasPublicados': 1 } });
    await contabilizarTags(tags, 1);
  }

  return responder(res, await temaParaDetalhe(tema, { autor: req.usuario }), { status: 201 });
});

// --- detalhe ----------------------------------------------------------------
async function acharTema(idOuSlug) {
  const porId = /^[a-f\d]{24}$/i.test(idOuSlug)
    ? await Theme.findOne({ _id: idOuSlug, deletedAt: null })
    : null;

  const tema = porId ?? (await Theme.findOne({ slug: idOuSlug, deletedAt: null }));
  if (!tema) throw ApiError.naoEncontrado('TEMA_NAO_ENCONTRADO', 'Tema não encontrado.');
  return tema;
}

function podeVer(tema, usuario) {
  if (tema.status === 'publicado') return true;
  if (!usuario) return false;
  if (String(tema.autorId) === String(usuario._id)) return true;
  return ['admin', 'moderator'].includes(usuario.papel);
}

export const detalhe = asyncHandler(async (req, res) => {
  const tema = await acharTema(req.params.idOuSlug);

  if (!podeVer(tema, req.usuario)) {
    // 404 e não 403: rascunho de outra pessoa não deve nem revelar que existe.
    throw ApiError.naoEncontrado('TEMA_NAO_ENCONTRADO', 'Tema não encontrado.');
  }

  // Buffer de visualizações: sem processo vivo no serverless, o flush sai no
  // fim desta requisição quando o buffer enche, e o cron fecha o resto.
  if (tema.status === 'publicado' && String(tema.autorId) !== String(req.usuario?._id)) {
    const cheio = registrarVisualizacao(tema._id);
    if (cheio) res.on('finish', () => flushVisualizacoes());
  }

  return responder(res, await temaParaDetalhe(tema));
});

// --- edição -----------------------------------------------------------------
export const atualizar = asyncHandler(async (req, res) => {
  const tema = await acharTema(req.params.id);
  exigirAutoria(tema, req.usuario);

  const antes = {};
  const depois = {};

  for (const campo of ['titulo', 'descricao', 'categoria', 'licenca', 'visibilidade']) {
    if (req.body[campo] !== undefined && req.body[campo] !== tema[campo]) {
      antes[campo] = tema[campo];
      tema[campo] = req.body[campo];
      depois[campo] = req.body[campo];
    }
  }

  if (req.body.tags) {
    const novas = normalizarTags(req.body.tags);
    if (tema.status === 'publicado') {
      await contabilizarTags(tema.tags, -1);
      await contabilizarTags(novas, 1);
    }
    antes.tags = tema.tags;
    tema.tags = novas;
    depois.tags = novas;
  }

  if (req.body.manifest) {
    tema.manifest = req.body.manifest;
    depois.manifest = 'alterado';
  }

  // O slug é imutável depois de publicado: link compartilhado não pode quebrar.
  await tema.save();

  await auditar({
    atorId: req.usuario._id,
    acao: 'editou_tema',
    recurso: 'theme',
    recursoId: tema._id,
    antes,
    depois,
    ipHash: ipHash(ipDaRequisicao(req))
  });

  return responder(res, await temaParaDetalhe(tema));
});

export const publicar = asyncHandler(async (req, res) => {
  const tema = await acharTema(req.params.id);
  exigirAutoria(tema, req.usuario);

  if (!req.usuario.emailVerificado) {
    throw new ApiError(403, 'EMAIL_NAO_VERIFICADO', 'Confirme seu e-mail para publicar.');
  }
  if (tema.status === 'publicado') {
    throw ApiError.conflito('TEMA_JA_PUBLICADO', 'Este tema já está publicado.');
  }

  const status = statusAoPublicar();
  tema.status = status;
  tema.publicadoEm = status === 'publicado' ? new Date() : null;
  tema.motivoRejeicao = null;
  recalcularHotScore(tema);
  await tema.save();

  if (status === 'publicado') {
    await User.updateOne({ _id: tema.autorId }, { $inc: { 'stats.temasPublicados': 1 } });
    await contabilizarTags(tema.tags, 1);
  }

  await auditar({
    atorId: req.usuario._id,
    acao: 'publicou_tema',
    recurso: 'theme',
    recursoId: tema._id,
    depois: { status },
    ipHash: ipHash(ipDaRequisicao(req))
  });

  return responder(res, await temaParaDetalhe(tema));
});

export const remover = asyncHandler(async (req, res) => {
  const tema = await acharTema(req.params.id);
  exigirAutoria(tema, req.usuario);

  const estavaPublicado = tema.status === 'publicado';

  // Soft delete: conteúdo social não some de verdade.
  tema.deletedAt = new Date();
  tema.status = 'removido';
  await tema.save();

  if (estavaPublicado) {
    await User.updateOne({ _id: tema.autorId }, { $inc: { 'stats.temasPublicados': -1 } });
    await contabilizarTags(tema.tags, -1);
  }

  // O binário só sai do storage quando nenhum tema aponta mais para ele.
  await liberarAsset(tema.fundo?.assetId);
  await liberarAsset(tema.capaAssetId);

  await auditar({
    atorId: req.usuario._id,
    acao: 'removeu_tema',
    recurso: 'theme',
    recursoId: tema._id,
    ipHash: ipHash(ipDaRequisicao(req))
  });

  return responder(res, { removido: true, id: String(tema._id) });
});

// --- relacionados -----------------------------------------------------------
export const relacionados = asyncHandler(async (req, res) => {
  const tema = await acharTema(req.params.id);

  const temas = await Theme.find({
    _id: mongoose.trusted({ $ne: tema._id }),
    status: 'publicado',
    visibilidade: 'publico',
    deletedAt: null,
    $or: [{ categoria: tema.categoria }, { tags: mongoose.trusted({ $in: tema.tags ?? [] }) }]
  })
    .sort({ hotScore: -1, _id: -1 })
    .limit(6)
    .lean();

  const assets = await carregarAssets(temas.flatMap((t) => [t.capaAssetId, t.fundo?.assetId]));
  return responderLista(
    res,
    temas.map((t) => temaParaCard(t, { assets })),
    { total: temas.length }
  );
});

// --- download ---------------------------------------------------------------
function manifestExportado(tema, autor) {
  const manifest = tema.manifest?.toObject ? tema.manifest.toObject() : tema.manifest;
  const hud = { ...manifest.hud };
  if (hud.layout instanceof Map) hud.layout = Object.fromEntries(hud.layout);
  if (hud.posicoes instanceof Map) hud.posicoes = Object.fromEntries(hud.posicoes);

  return {
    formato: 'auravision-theme',
    versao: 1,
    origem: { id: String(tema._id), slug: tema.slug, titulo: tema.titulo },
    autor: autor ? { nome: autor.nome, handle: autor.handle } : null,
    licenca: tema.licenca,
    categoria: tema.categoria,
    tags: tema.tags,
    descricao: tema.descricao,
    dispositivo: { modelo: 'Turzx 3.5" IPS', resolucao: RESOLUCAO_TURZX, largura: 480, altura: 320 },
    fundo: {
      origem: tema.fundo.origem,
      sceneId: tema.fundo.sceneId,
      formato: tema.fundo.formato,
      // No pacote, a mídia enviada vira arquivo local.
      arquivo: tema.fundo.origem === 'upload' ? `background.${tema.fundo.formato}` : null
    },
    manifest: { ...manifest, hud },
    exportadoEm: new Date().toISOString()
  };
}

const LEIA_ME = `AuraVision — tema para a Telinha Turzx 3.5" IPS (480x320)

Como usar:
1. Abra o painel do AuraVision.
2. Vá em "Theme Studio" e clique em "Importar tema".
3. Escolha o arquivo manifest.json deste pacote.

Se o pacote tiver um arquivo background.*, ele e o fundo do tema: envie-o na aba
"Upload" antes de importar, para que o painel encontre a midia.

Temas com fundo do pacote nativo nao trazem arquivo de midia: o painel ja tem a
cena localmente, e o manifest so guarda o id dela.
`;

export const baixar = asyncHandler(async (req, res) => {
  const tema = await acharTema(req.params.id);
  if (!podeVer(tema, req.usuario)) {
    throw ApiError.naoEncontrado('TEMA_NAO_ENCONTRADO', 'Tema não encontrado.');
  }

  // Conta 1 por (tema, usuário) ou (tema, ip) a cada 24h. Sem isso um F5 na
  // página infla o contador que ordena o feed. O autor baixando o próprio tema
  // também não conta.
  if (tema.status === 'publicado' && String(tema.autorId) !== String(req.usuario?._id)) {
    const ip = ipDaRequisicao(req);
    await registrarDownload({
      themeId: tema._id,
      userId: req.usuario?._id ?? null,
      ipHash: ipHash(ip),
      userAgentHash: hashUserAgent(req.headers['user-agent'])
    });
  }

  const autor = await User.findById(tema.autorId).lean();
  const manifest = manifestExportado(tema, autor);

  if (req.query.formato === 'json') {
    res.setHeader('Content-Disposition', `attachment; filename="${tema.slug}.json"`);
    return res.json(manifest);
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${tema.slug}.avtheme"`);

  const zip = new ZipArchive({ zlib: { level: 9 } });
  zip.on('error', (erro) => {
    // O cabeçalho já foi enviado: não dá para trocar por um 500 com JSON.
    req.log?.error({ err: erro }, 'Falha ao montar o pacote .avtheme');
    res.destroy(erro);
  });
  zip.pipe(res);

  zip.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });
  zip.append(LEIA_ME, { name: 'LEIA-ME.txt' });

  // Fundo nativo não vai no pacote: o painel já tem a cena em /public.
  if (tema.fundo.origem === 'upload' && tema.fundo.assetId) {
    const asset = await Asset.findById(tema.fundo.assetId).lean();
    const urls = urlsDoAsset(asset);
    if (urls) {
      const resposta = await fetch(urls.url).catch(() => null);
      if (resposta?.ok) {
        zip.append(Buffer.from(await resposta.arrayBuffer()), {
          name: `background.${tema.fundo.formato}`
        });
      }
    }
  }

  if (tema.capaAssetId) {
    const capa = await Asset.findById(tema.capaAssetId).lean();
    const urls = urlsDoAsset(capa);
    if (urls) {
      const resposta = await fetch(urls.url480).catch(() => null);
      if (resposta?.ok) {
        zip.append(Buffer.from(await resposta.arrayBuffer()), { name: 'cover.webp' });
      }
    }
  }

  await zip.finalize();
  return undefined;
});

// Exposto para o cron e para o encerramento gracioso do Render.
export const descarregarVisualizacoes = flushVisualizacoes;
export const cenaNativaPorId = (id) => CENAS_NATIVAS_POR_ID[id] ?? null;
