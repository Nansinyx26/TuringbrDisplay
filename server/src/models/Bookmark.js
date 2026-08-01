import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';

// O "favoritar" que já existe no painel, agora com dono.
const bookmarkSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    themeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theme', required: true }
  },
  opcoesPadrao
);

bookmarkSchema.index({ userId: 1, themeId: 1 }, { unique: true });
bookmarkSchema.index({ userId: 1, createdAt: -1 });

export const Bookmark = mongoose.models.Bookmark ?? mongoose.model('Bookmark', bookmarkSchema);
