import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { JANELA_EDICAO_COMENTARIO_MS } from '../constants/dominio.js';

// Máximo 2 níveis: raiz e resposta. Soft delete preserva as respostas — o
// front mostra "comentário removido" no lugar do corpo.
const commentSchema = new mongoose.Schema(
  {
    themeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theme', required: true },
    autorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null },
    // Texto puro. Nada de HTML: o front renderiza sem dangerouslySetInnerHTML.
    corpo: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
    editadoEm: { type: Date, default: null },
    mencoes: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
    reportadoCount: { type: Number, default: 0, min: 0 },
    deletedAt: { type: Date, default: null }
  },
  opcoesPadrao
);

commentSchema.index({ themeId: 1, createdAt: -1 });
commentSchema.index({ themeId: 1, parentId: 1, createdAt: 1 });
commentSchema.index({ parentId: 1 });
commentSchema.index({ autorId: 1, createdAt: -1 });

commentSchema.methods.podeEditarSemMarca = function podeEditarSemMarca() {
  return Date.now() - this.createdAt.getTime() <= JANELA_EDICAO_COMENTARIO_MS;
};

export const Comment = mongoose.models.Comment ?? mongoose.model('Comment', commentSchema);
