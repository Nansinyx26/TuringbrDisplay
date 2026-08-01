import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';

// Só para autocomplete e nuvem de tags. A verdade sobre as tags de um tema
// está em themes.tags.
const tagSchema = new mongoose.Schema(
  {
    nome: { type: String, required: true, lowercase: true, trim: true, maxlength: 30 },
    contagem: { type: Number, default: 0, min: 0 }
  },
  opcoesPadrao
);

tagSchema.index({ nome: 1 }, { unique: true });
tagSchema.index({ contagem: -1 });

export const Tag = mongoose.models.Tag ?? mongoose.model('Tag', tagSchema);
