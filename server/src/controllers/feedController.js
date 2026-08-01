import { createHash } from 'node:crypto';

import { Tag } from '../models/Tag.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responderLista } from '../utils/resposta.js';
import { urlsDoAsset } from '../services/mediaService.js';
import { construirFiltro, idDoAutor, buscarPagina, marcasDoUsuario } from '../services/feedService.js';
import { RESOLUCAO_TURZX } from '../constants/dominio.js';

function cardDoFeed(item, { minhaReacao = null, favoritado = false } = {}) {
  return {
    id: String(item._id),
    titulo: item.titulo,
    slug: item.slug,
    categoria: item.categoria,
    tags: item.tags ?? [],
    resolucao: item.resolucao ?? RESOLUCAO_TURZX,
    licenca: item.licenca,
    oficial: Boolean(item.oficial),
    hudStyle: item.manifest?.hud?.style ?? null,
    cores: item.manifest?.customColors ?? null,
    fundo: {
      origem: item.fundo?.origem,
      sceneId: item.fundo?.sceneId ?? null,
      formato: item.fundo?.formato ?? null
    },
    // Capa própria quando existe; senão a própria mídia serve de prévia.
    capa: urlsDoAsset(item.capaAsset) ?? urlsDoAsset(item.fundoAsset),
    metrics: item.metrics,
    hotScore: item.hotScore,
    autor: item.autor
      ? {
          id: String(item.autor._id),
          nome: item.autor.nome,
          handle: item.autor.handle,
          avatarUrl: item.autor.avatarUrl ?? null
        }
      : null,
    minhaReacao,
    favoritado,
    publicadoEm: item.publicadoEm
  };
}

export const feed = asyncHandler(async (req, res) => {
  const { ordenar, categoria, tags, hudStyle, autor, busca, oficial, cursor, limite } = req.query;

  const filtroBase = construirFiltro({
    categoria,
    tags,
    hudStyle,
    oficial,
    autorId: await idDoAutor(autor)
  });

  const { itens, proximoCursor } = await buscarPagina({
    ordenar,
    limite,
    cursor,
    filtroBase,
    busca
  });

  // Duas queries fixas para quem está logado; zero para quem não está.
  const { reacoesPorTema, favoritados } = await marcasDoUsuario(
    req.usuario?._id,
    itens.map((i) => i._id)
  );

  const dados = itens.map((item) =>
    cardDoFeed(item, {
      minhaReacao: reacoesPorTema.get(String(item._id)) ?? null,
      favoritado: favoritados.has(String(item._id))
    })
  );

  // Cache só para anônimo: a resposta de quem está logado carrega minhaReacao
  // e favoritado, que são pessoais e não podem ir para cache compartilhado.
  if (!req.usuario) {
    const etag = `W/"${createHash('sha1').update(JSON.stringify(dados)).digest('base64url')}"`;

    if (req.headers['if-none-match'] === etag) {
      res.setHeader('Cache-Control', 'public, max-age=30');
      return res.status(304).end();
    }

    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=30');
  } else {
    res.setHeader('Cache-Control', 'private, no-store');
  }

  return responderLista(res, dados, { proximoCursor });
});

// Nuvem de tags para o autocomplete do filtro.
export const listarTags = asyncHandler(async (req, res) => {
  const filtro = req.query.busca
    ? // Escape: o termo vira literal dentro do regex, nunca padrão executável.
      { nome: new RegExp(`^${escaparRegex(req.query.busca)}`) }
    : {};

  const tags = await Tag.find(filtro)
    .sort({ contagem: -1, nome: 1 })
    .limit(req.query.limite)
    .select('nome contagem')
    .lean();

  return responderLista(
    res,
    tags.map((t) => ({ nome: t.nome, contagem: t.contagem })),
    { total: tags.length }
  );
});

function escaparRegex(texto) {
  return String(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
