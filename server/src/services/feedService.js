import mongoose from 'mongoose';
import { Theme } from '../models/Theme.js';
import { User } from '../models/User.js';
import { Reaction } from '../models/Reaction.js';
import { Bookmark } from '../models/Bookmark.js';
import { codificarCursor, decodificarCursor, filtroDepoisDe, valorTipado } from '../utils/cursor.js';

// ---------------------------------------------------------------------------
// Ordem do pipeline: $match → $sort → $limit e SÓ ENTÃO $lookup/$project.
//
// Não é estilo: o M0 aborta ordenação em memória acima de 32 MB e ignora
// allowDiskUse. Ordenar depois de um $lookup tira o $sort do índice e a query
// morre assim que a coleção crescer. Cada ordenação tem seu índice composto
// terminando em _id, que é o desempate do cursor.
// ---------------------------------------------------------------------------
const ORDENACOES = {
  recentes: { campo: 'publicadoEm', indice: 'status_1_publicadoEm_-1__id_-1' },
  hot: { campo: 'hotScore', indice: 'status_1_hotScore_-1__id_-1' },
  downloads: { campo: 'metrics.downloads', indice: 'status_1_metrics.downloads_-1__id_-1' },
  populares: { campo: 'metrics.reacoes', indice: 'status_1_metrics.reacoes_-1__id_-1' }
};

// Só o necessário para o card. O manifest inteiro sai apenas no detalhe — são
// 50 widgets com posição, e mandar isso em cada item da lista queimaria o
// orçamento de 10 GB de saída por semana do M0.
const PROJECAO_CARD = {
  titulo: 1,
  slug: 1,
  categoria: 1,
  tags: 1,
  resolucao: 1,
  licenca: 1,
  oficial: 1,
  status: 1,
  fundo: 1,
  capaAssetId: 1,
  metrics: 1,
  hotScore: 1,
  publicadoEm: 1,
  createdAt: 1,
  autorId: 1,
  'manifest.hud.style': 1,
  'manifest.customColors': 1
};

export function construirFiltro({ categoria, tags, hudStyle, autorId, oficial }) {
  const filtro = {
    status: 'publicado',
    visibilidade: 'publico',
    deletedAt: null
  };

  if (categoria) filtro.categoria = categoria;
  if (tags?.length) filtro.tags = { $in: tags };
  if (hudStyle) filtro['manifest.hud.style'] = hudStyle;
  if (autorId) filtro.autorId = autorId;
  if (oficial !== undefined) filtro.oficial = oficial;

  return filtro;
}

// Handle → id. Só roda quando o filtro por autor é usado.
export async function idDoAutor(handle) {
  if (!handle) return undefined;
  const autor = await User.findOne({ handle, deletedAt: null }).select('_id').lean();
  // Handle inexistente devolve um id impossível em vez de ignorar o filtro:
  // ignorar mostraria o feed inteiro para quem pediu o perfil de alguém.
  return autor?._id ?? new mongoose.Types.ObjectId('000000000000000000000000');
}

export async function buscarPagina({ ordenar, limite, cursor, filtroBase, busca }) {
  // Busca textual ordena por relevância: o índice de texto serve o $match e o
  // conjunto de resultados é pequeno, então o sort por score não é o problema
  // que o sort do feed cronológico seria.
  if (busca) return paginaPorRelevancia({ limite, cursor, filtroBase, busca });

  const { campo } = ORDENACOES[ordenar];
  const posicao = decodificarCursor(cursor);

  const match = { ...filtroBase };
  if (posicao) {
    Object.assign(
      match,
      filtroDepoisDe({ campo, valor: valorTipado(campo, posicao.valor), id: posicao.id })
    );
  }

  const itens = await Theme.aggregate([
    { $match: match },
    { $sort: { [campo]: -1, _id: -1 } },
    // +1 para saber se existe próxima página sem uma segunda contagem.
    { $limit: limite + 1 },
    ...ESTAGIOS_DE_JUNCAO
  ]);

  return montarResposta({ itens, limite, campo });
}

async function paginaPorRelevancia({ limite, cursor, filtroBase, busca }) {
  const posicao = decodificarCursor(cursor);

  const itens = await Theme.aggregate([
    // $text precisa ser o primeiro estágio do $match.
    { $match: { $text: { $search: busca }, ...filtroBase } },
    { $addFields: { relevancia: { $meta: 'textScore' } } },
    ...(posicao
      ? [
          {
            $match: {
              $or: [
                { relevancia: { $lt: posicao.valor } },
                { relevancia: posicao.valor, _id: { $lt: posicao.id } }
              ]
            }
          }
        ]
      : []),
    { $sort: { relevancia: -1, _id: -1 } },
    { $limit: limite + 1 },
    ...ESTAGIOS_DE_JUNCAO
  ]);

  return montarResposta({ itens, limite, campo: 'relevancia' });
}

// $lookup só DEPOIS do $limit: junta no máximo `limite+1` documentos, não a
// coleção inteira. Autor e capa em uma query só, sem N+1.
const ESTAGIOS_DE_JUNCAO = [
  {
    $lookup: {
      from: 'users',
      localField: 'autorId',
      foreignField: '_id',
      pipeline: [{ $project: { nome: 1, handle: 1, avatarUrl: 1 } }],
      as: 'autor'
    }
  },
  {
    $lookup: {
      from: 'assets',
      localField: 'capaAssetId',
      foreignField: '_id',
      pipeline: [{ $project: { chave: 1, tipo: 1, mime: 1, largura: 1, altura: 1, avisos: 1, bytes: 1 } }],
      as: 'capaAsset'
    }
  },
  {
    $lookup: {
      from: 'assets',
      localField: 'fundo.assetId',
      foreignField: '_id',
      pipeline: [{ $project: { chave: 1, tipo: 1, mime: 1, largura: 1, altura: 1, avisos: 1, bytes: 1 } }],
      as: 'fundoAsset'
    }
  },
  {
    $project: {
      ...PROJECAO_CARD,
      relevancia: 1,
      autor: { $first: '$autor' },
      capaAsset: { $first: '$capaAsset' },
      fundoAsset: { $first: '$fundoAsset' }
    }
  }
];

function montarResposta({ itens, limite, campo }) {
  const temMais = itens.length > limite;
  const pagina = temMais ? itens.slice(0, limite) : itens;
  const ultimo = pagina.at(-1);

  const proximoCursor =
    temMais && ultimo
      ? codificarCursor({ valor: valorDoCampo(ultimo, campo), id: ultimo._id })
      : null;

  return { itens: pagina, proximoCursor };
}

function valorDoCampo(documento, campo) {
  return campo.split('.').reduce((atual, parte) => atual?.[parte], documento);
}

// ---------------------------------------------------------------------------
// enriquecimento por usuário logado
// ---------------------------------------------------------------------------
// DUAS queries fixas, nunca $lookup e nunca uma por item: o teto do M0 é 100
// operações por segundo, e um N+1 aqui derruba o feed inteiro.
export async function marcasDoUsuario(userId, idsDaPagina) {
  if (!userId || idsDaPagina.length === 0) {
    return { reacoesPorTema: new Map(), favoritados: new Set() };
  }

  const ids = mongoose.trusted({ $in: idsDaPagina });

  const [reacoes, favoritos] = await Promise.all([
    Reaction.find({ userId, themeId: ids }).select('themeId tipo').lean(),
    Bookmark.find({ userId, themeId: ids }).select('themeId').lean()
  ]);

  const reacoesPorTema = new Map();
  for (const r of reacoes) {
    const chave = String(r.themeId);
    if (!reacoesPorTema.has(chave)) reacoesPorTema.set(chave, []);
    reacoesPorTema.get(chave).push(r.tipo);
  }

  return {
    reacoesPorTema,
    favoritados: new Set(favoritos.map((f) => String(f.themeId)))
  };
}

export function indiceDeOrdenacao(ordenar) {
  return ORDENACOES[ordenar]?.indice ?? null;
}

export { ORDENACOES as ORDENACOES_DO_FEED };
