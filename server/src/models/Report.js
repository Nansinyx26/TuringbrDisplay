import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { TIPOS_ALVO_DENUNCIA, MOTIVOS_DENUNCIA, STATUS_DENUNCIA } from '../constants/dominio.js';

const reportSchema = new mongoose.Schema(
  {
    tipoAlvo: { type: String, enum: TIPOS_ALVO_DENUNCIA, required: true },
    alvoId: { type: mongoose.Schema.Types.ObjectId, required: true },
    denuncianteId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    motivo: { type: String, enum: MOTIVOS_DENUNCIA, required: true },
    detalhe: { type: String, default: '', maxlength: 500, trim: true },
    status: { type: String, enum: STATUS_DENUNCIA, default: 'aberto' },
    resolvidoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolucao: { type: String, default: null, maxlength: 500 }
  },
  opcoesPadrao
);

// Fila de moderação: abertos primeiro, mais antigos no topo.
reportSchema.index({ status: 1, createdAt: 1 });
reportSchema.index({ tipoAlvo: 1, alvoId: 1 });
// Uma denúncia por pessoa por alvo — evita brigada inflando a fila.
reportSchema.index({ denuncianteId: 1, tipoAlvo: 1, alvoId: 1 }, { unique: true });

export const Report = mongoose.models.Report ?? mongoose.model('Report', reportSchema);
