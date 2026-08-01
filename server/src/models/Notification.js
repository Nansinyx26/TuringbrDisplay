import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { TIPOS_NOTIFICACAO, TTL_NOTIFICACOES_SEG } from '../constants/dominio.js';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tipo: { type: String, enum: TIPOS_NOTIFICACAO, required: true },
    atorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    themeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theme', default: null },
    commentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null },
    lida: { type: Boolean, default: false },
    // Agrupamento ("Fulano e mais 4 reagiram") mora aqui.
    payload: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { ...opcoesPadrao, minimize: false }
);

notificationSchema.index({ userId: 1, lida: 1, createdAt: -1 });
// Agrupa reações do mesmo tipo no mesmo tema em vez de criar uma por clique.
notificationSchema.index({ userId: 1, tipo: 1, themeId: 1, lida: 1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: TTL_NOTIFICACOES_SEG });

export const Notification =
  mongoose.models.Notification ?? mongoose.model('Notification', notificationSchema);
