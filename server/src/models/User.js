import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import { PAPEIS, STATUS_USUARIO, PROVEDORES, HANDLE } from '../constants/dominio.js';

// Uma conta pode ter e-mail/senha E Google ao mesmo tempo: é isto que permite
// "entrar com Gmail ou sem Gmail" caindo sempre no mesmo usuário.
const provedorSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: PROVEDORES, required: true },
    providerId: { type: String, default: null },
    vinculadoEm: { type: Date, default: Date.now }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    nome: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    handle: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [HANDLE, 'O @ deve ter de 3 a 20 caracteres, só letras minúsculas, números e _.']
    },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerificado: { type: Boolean, default: false },
    // select:false para o hash nunca sair por acidente numa resposta.
    senhaHash: { type: String, default: null, select: false },
    provedores: { type: [provedorSchema], default: [] },
    avatarUrl: { type: String, default: null },
    bio: { type: String, default: '', maxlength: 200, trim: true },
    papel: { type: String, enum: PAPEIS, default: 'user' },
    status: { type: String, enum: STATUS_USUARIO, default: 'ativo' },
    stats: {
      temasPublicados: { type: Number, default: 0, min: 0 },
      downloadsRecebidos: { type: Number, default: 0, min: 0 },
      reacoesRecebidas: { type: Number, default: 0, min: 0 }
    },
    // Espelho do DEFAULT_PREFERENCES do painel (PUT /users/me/preferencias).
    preferencias: { type: mongoose.Schema.Types.Mixed, default: null },
    ultimoLoginEm: { type: Date, default: null },

    // --- material sensível: select:false em tudo ---------------------------
    // Tokens ficam como hash. Guardar em campos do usuário em vez de coleção
    // própria economiza os 512 MB do M0 e some junto com a conta.
    verificacao: {
      tokenHash: { type: String, default: null, select: false },
      expiraEm: { type: Date, default: null, select: false },
      enviadoEm: { type: Date, default: null, select: false }
    },
    reset: {
      tokenHash: { type: String, default: null, select: false },
      expiraEm: { type: Date, default: null, select: false }
    },
    // Bloqueio progressivo de login (1min → 5min → 15min após 5 falhas).
    seguranca: {
      falhasLogin: { type: Number, default: 0, select: false },
      primeiraFalhaEm: { type: Date, default: null, select: false },
      bloqueadoAte: { type: Date, default: null, select: false }
    },

    deletedAt: { type: Date, default: null }
  },
  { ...opcoesPadrao, minimize: false }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ handle: 1 }, { unique: true });
userSchema.index({ 'provedores.provider': 1, 'provedores.providerId': 1 });

userSchema.methods.temProvedor = function temProvedor(provider) {
  return this.provedores.some((p) => p.provider === provider);
};

// Pode publicar? Regra da seção 5.2: conta não verificada navega e comenta,
// mas não publica.
userSchema.methods.podePublicar = function podePublicar() {
  return this.status === 'ativo' && this.emailVerificado;
};

// Projeção pública — nunca inclui e-mail nem hash.
userSchema.methods.perfilPublico = function perfilPublico() {
  return {
    id: String(this._id),
    nome: this.nome,
    handle: this.handle,
    avatarUrl: this.avatarUrl,
    bio: this.bio,
    papel: this.papel,
    stats: this.stats,
    criadoEm: this.createdAt
  };
};

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
