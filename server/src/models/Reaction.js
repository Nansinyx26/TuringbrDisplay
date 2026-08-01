import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { TIPOS_REACAO } from '../constants/dominio.js';

// Uma reação por tipo por usuário. O índice único é o que faz o toggle ser
// seguro sob clique repetido: a segunda inserção do mesmo tipo falha (11000) e
// o serviço interpreta como "remover".
const reactionSchema = new mongoose.Schema(
  {
    themeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theme', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tipo: { type: String, enum: TIPOS_REACAO, required: true }
  },
  opcoesPadrao
);

reactionSchema.index({ themeId: 1, userId: 1, tipo: 1 }, { unique: true });
// Para montar `minhaReacao` da página do feed em UMA query.
reactionSchema.index({ userId: 1, themeId: 1 });

export const Reaction = mongoose.models.Reaction ?? mongoose.model('Reaction', reactionSchema);
