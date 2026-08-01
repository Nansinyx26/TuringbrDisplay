import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { TTL_AUDITORIA_SEG } from '../constants/dominio.js';

// `antes`/`depois` guardam SÓ os campos que mudaram. Documento inteiro aqui
// duplicaria a base dentro dos 512 MB do M0.
const auditLogSchema = new mongoose.Schema(
  {
    atorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    acao: { type: String, required: true, maxlength: 60 },
    recurso: { type: String, required: true, maxlength: 40 },
    recursoId: { type: mongoose.Schema.Types.ObjectId, default: null },
    antes: { type: mongoose.Schema.Types.Mixed, default: null },
    depois: { type: mongoose.Schema.Types.Mixed, default: null },
    ipHash: { type: String, default: null }
  },
  { ...opcoesPadrao, minimize: false }
);

auditLogSchema.index({ atorId: 1, createdAt: -1 });
auditLogSchema.index({ recurso: 1, recursoId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: TTL_AUDITORIA_SEG });

export const AuditLog = mongoose.models.AuditLog ?? mongoose.model('AuditLog', auditLogSchema);
