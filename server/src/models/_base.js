// Convenções compartilhadas por todos os models.

export const opcoesPadrao = {
  timestamps: true,
  versionKey: false,
  toJSON: {
    virtuals: true,
    transform(_doc, saida) {
      saida.id = String(saida._id);
      delete saida._id;
      return saida;
    }
  },
  toObject: { virtuals: true }
};

// Conteúdo social nunca some de verdade: filtre sempre por isto.
export const naoRemovido = { deletedAt: null };
