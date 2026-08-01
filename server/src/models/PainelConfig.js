// Configuração do painel (tema, fundo, HUD, widgets) de um dispositivo.
//
// É o estado que hoje mora no localStorage do navegador. Guardar no Atlas dá
// duas coisas que o localStorage não dá: o mesmo setup em outra máquina e
// sobrevivência a "limpar dados do navegador".
//
// Ainda não há login (Fase 2). Até lá o dono do documento é o `dispositivoId`,
// um UUID gerado no cliente — imprevisível, mas não é autenticação: quem
// souber o id consegue ler e escrever. Quando o /auth entrar, este model ganha
// `usuarioId` e a rota passa a exigir token.

import mongoose from 'mongoose';

// O payload é o JSON do painel inteiro. Não modelamos campo a campo de
// propósito: o formato do front muda a cada versão e um schema rígido aqui só
// geraria erro de validação em cima de dado que o próprio front sabe mesclar
// (ThemeStorage.mergeWithDefaults).
const painelConfigSchema = new mongoose.Schema(
  {
    dispositivoId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 8,
      maxlength: 64,
      match: /^[A-Za-z0-9_-]+$/
    },
    nome: { type: String, trim: true, maxlength: 60, default: '' },
    config: { type: mongoose.Schema.Types.Mixed, required: true },
    // Contador de gravações — serve para o cliente detectar que a nuvem está
    // à frente do que ele tem em mãos.
    revisao: { type: Number, default: 1, min: 1 },
    origem: { type: String, trim: true, maxlength: 40, default: 'painel-web' }
  },
  {
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    // minimize:false para não apagar objetos vazios do config (ex.: layout {}).
    minimize: false,
    versionKey: false
  }
);

// Limpeza do M0: configs abandonadas somem em 1 ano sem gravação.
painelConfigSchema.index({ atualizadoEm: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

painelConfigSchema.methods.paraResposta = function paraResposta() {
  return {
    dispositivoId: this.dispositivoId,
    nome: this.nome,
    config: this.config,
    revisao: this.revisao,
    origem: this.origem,
    criadoEm: this.criadoEm,
    atualizadoEm: this.atualizadoEm
  };
};

export const PainelConfig = mongoose.models.PainelConfig
  ?? mongoose.model('PainelConfig', painelConfigSchema);
