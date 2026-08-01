import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { TIPOS_ASSET, PROVEDORES_STORAGE } from '../constants/dominio.js';

// Metadado do arquivo — o binário mora no Cloudinary/S3, nunca no Mongo.
//
// `chave` é o public_id (Cloudinary) ou a key (S3). A URL de entrega é montada
// na leitura pelo adapter de storage: guardar URL pronta amarra o documento ao
// provedor e ao token de analytics que o SDK anexa.
const assetSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tipo: { type: String, enum: TIPOS_ASSET, required: true },
    provider: { type: String, enum: PROVEDORES_STORAGE, required: true },
    chave: { type: String, required: true },
    url: { type: String, default: null },
    urlThumb: { type: String, default: null },
    mime: { type: String, required: true },
    bytes: { type: Number, required: true, min: 0 },
    largura: { type: Number, default: null, min: 0 },
    altura: { type: Number, default: null, min: 0 },
    duracaoMs: { type: Number, default: null, min: 0 },
    // Dedupe: etag do provedor. Mesmo arquivo do mesmo dono reaproveita.
    hashSha256: { type: String, required: true },
    // Refcount: só apaga do storage quando zera.
    usadoPor: { type: Number, default: 0, min: 0 },
    varreduraOk: { type: Boolean, default: true },
    // Ex.: 'resolucao_divergente' quando a mídia não é 480×320 e vai ser
    // normalizada por transformação do CDN em vez de rejeitada.
    avisos: { type: [String], default: [] }
  },
  opcoesPadrao
);

assetSchema.index({ hashSha256: 1 });
assetSchema.index({ ownerId: 1, hashSha256: 1 });
assetSchema.index({ usadoPor: 1 });

export const Asset = mongoose.models.Asset ?? mongoose.model('Asset', assetSchema);
