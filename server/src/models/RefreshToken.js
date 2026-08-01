import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';

// Só o hash do token vive aqui. Vazamento do banco não dá sessão a ninguém.
//
// `familia` agrupa a cadeia de rotações de um mesmo login: se um token já
// revogado for reapresentado (sinal de roubo), a família inteira cai.
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    familia: { type: String, required: true },
    revogadoEm: { type: Date, default: null },
    substituidoPor: { type: String, default: null },
    userAgent: { type: String, default: null, maxlength: 300 },
    ipHash: { type: String, default: null },
    expiraEm: { type: Date, required: true }
  },
  opcoesPadrao
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ userId: 1 });
refreshTokenSchema.index({ familia: 1 });
// TTL: o Mongo apaga sozinho quando expira — sem isso a coleção cresce para
// sempre dentro dos 512 MB do M0.
refreshTokenSchema.index({ expiraEm: 1 }, { expireAfterSeconds: 0 });

refreshTokenSchema.methods.estaValido = function estaValido() {
  return !this.revogadoEm && this.expiraEm > new Date();
};

export const RefreshToken =
  mongoose.models.RefreshToken ?? mongoose.model('RefreshToken', refreshTokenSchema);
