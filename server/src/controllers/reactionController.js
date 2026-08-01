import mongoose from 'mongoose';

import { Reaction } from '../models/Reaction.js';
import { Bookmark } from '../models/Bookmark.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder } from '../utils/resposta.js';
import { temaVisivel, ajustarMetrica } from '../services/socialService.js';
import { notificarReacao } from '../services/notificationService.js';

async function reacoesDoUsuario(themeId, userId) {
  const minhas = await Reaction.find({ themeId, userId }).select('tipo').lean();
  return minhas.map((r) => r.tipo);
}

// POST /themes/:id/reacoes — toggle. Mandar o mesmo tipo de novo remove.
export const alternar = asyncHandler(async (req, res) => {
  const tema = await temaVisivel(req.params.id);
  const { tipo } = req.body;
  const userId = req.usuario._id;

  const existente = await Reaction.findOne({ themeId: tema._id, userId, tipo });

  if (existente) {
    await Reaction.deleteOne({ _id: existente._id });
    await ajustarMetrica(tema._id, 'reacoes', -1, { [`metrics.reacoesPorTipo.${tipo}`]: -1 });
    await User.updateOne({ _id: tema.autorId }, { $inc: { 'stats.reacoesRecebidas': -1 } });

    return responder(res, {
      reagiu: false,
      tipo,
      minhaReacao: await reacoesDoUsuario(tema._id, userId)
    });
  }

  try {
    await Reaction.create({ themeId: tema._id, userId, tipo });
  } catch (erro) {
    // Clique duplo: o índice único resolve a corrida. O estado final é o
    // mesmo, então não é erro para quem clicou.
    if (erro?.code === 11000) {
      return responder(res, {
        reagiu: true,
        tipo,
        minhaReacao: await reacoesDoUsuario(tema._id, userId)
      });
    }
    throw erro;
  }

  await ajustarMetrica(tema._id, 'reacoes', 1, { [`metrics.reacoesPorTipo.${tipo}`]: 1 });
  await User.updateOne({ _id: tema.autorId }, { $inc: { 'stats.reacoesRecebidas': 1 } });

  await notificarReacao({
    autorDoTema: tema.autorId,
    atorId: userId,
    themeId: tema._id,
    tipo,
    nomeDoAtor: req.usuario.nome
  });

  return responder(res, {
    reagiu: true,
    tipo,
    minhaReacao: await reacoesDoUsuario(tema._id, userId)
  });
});

// DELETE /themes/:id/reacoes/:tipo — remoção explícita, para o front não
// depender do toggle quando já sabe o estado.
export const remover = asyncHandler(async (req, res) => {
  const tema = await temaVisivel(req.params.id);
  const { tipo } = req.params;

  const apagada = await Reaction.findOneAndDelete({
    themeId: tema._id,
    userId: req.usuario._id,
    tipo
  });

  if (apagada) {
    await ajustarMetrica(tema._id, 'reacoes', -1, { [`metrics.reacoesPorTipo.${tipo}`]: -1 });
    await User.updateOne({ _id: tema.autorId }, { $inc: { 'stats.reacoesRecebidas': -1 } });
  }

  return responder(res, {
    reagiu: false,
    tipo,
    minhaReacao: await reacoesDoUsuario(tema._id, req.usuario._id)
  });
});

// POST /themes/:id/favoritar
export const favoritar = asyncHandler(async (req, res) => {
  const tema = await temaVisivel(req.params.id);

  await Bookmark.updateOne(
    { userId: req.usuario._id, themeId: tema._id },
    { $setOnInsert: { userId: req.usuario._id, themeId: tema._id } },
    { upsert: true }
  ).catch((erro) => {
    // Corrida de clique duplo no upsert: o estado final já é o desejado.
    if (erro?.code !== 11000) throw erro;
  });

  return responder(res, { favoritado: true, temaId: String(tema._id) });
});

// DELETE /themes/:id/favoritar
export const desfavoritar = asyncHandler(async (req, res) => {
  const tema = await temaVisivel(req.params.id);
  await Bookmark.deleteOne({ userId: req.usuario._id, themeId: tema._id });

  return responder(res, { favoritado: false, temaId: String(tema._id) });
});

export const ehObjectId = (v) => mongoose.Types.ObjectId.isValid(v);
