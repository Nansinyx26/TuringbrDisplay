import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { TTL_DOWNLOADS_SEG } from '../constants/dominio.js';

// Registro usado só para deduplicar a contagem (1 por tema por usuário/ip a
// cada 24h). IP nunca em claro — sempre sha256(ip + IP_SALT).
const downloadSchema = new mongoose.Schema(
  {
    themeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theme', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    ipHash: { type: String, required: true },
    userAgentHash: { type: String, default: null }
  },
  opcoesPadrao
);

downloadSchema.index({ themeId: 1, userId: 1, createdAt: -1 });
downloadSchema.index({ themeId: 1, ipHash: 1, createdAt: -1 });
// TTL de 90 dias: histórico de download não pode competir com os 512 MB do M0.
downloadSchema.index({ createdAt: 1 }, { expireAfterSeconds: TTL_DOWNLOADS_SEG });

export const Download = mongoose.models.Download ?? mongoose.model('Download', downloadSchema);
