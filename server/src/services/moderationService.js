import mongoose from 'mongoose';

import { Theme } from '../models/Theme.js';
import { Comment } from '../models/Comment.js';
import { Report } from '../models/Report.js';
import { ApiError } from '../utils/apiError.js';
import { auditar, revogarTodasAsSessoes } from './authService.js';
import { notificarModeracao } from './notificationService.js';
import { liberarAsset } from './mediaService.js';
import { contabilizarTags } from './themeService.js';
import { ajustarStat } from '../utils/contadores.js';

// Toda ação de moderação deixa rastro: quem fez, no quê, o antes e o depois.
// É o que permite reverter um engano e responder "por que meu tema sumiu?".

export async function moderarTema({ tema, acao, motivo, moderador, ipHash }) {
  const antes = { status: tema.status, motivoRejeicao: tema.motivoRejeicao };
  const estavaPublicado = tema.status === 'publicado';

  switch (acao) {
    case 'aprovar': {
      if (tema.status === 'publicado') {
        throw ApiError.conflito('TEMA_JA_PUBLICADO', 'Este tema já está publicado.');
      }
      tema.status = 'publicado';
      tema.publicadoEm = tema.publicadoEm ?? new Date();
      tema.motivoRejeicao = null;
      tema.deletedAt = null;
      break;
    }

    case 'rejeitar': {
      tema.status = 'rejeitado';
      tema.motivoRejeicao = motivo;
      tema.publicadoEm = null;
      break;
    }

    case 'remover': {
      tema.status = 'removido';
      tema.motivoRejeicao = motivo;
      tema.deletedAt = new Date();
      break;
    }

    case 'restaurar': {
      tema.status = 'publicado';
      tema.deletedAt = null;
      tema.motivoRejeicao = null;
      tema.publicadoEm = tema.publicadoEm ?? new Date();
      break;
    }

    default:
      throw ApiError.invalido('ACAO_DESCONHECIDA', 'Ação de moderação desconhecida.');
  }

  await tema.save();

  // Sai do ar: desconta do autor e da nuvem de tags.
  const virouPublico = tema.status === 'publicado';
  if (estavaPublicado && !virouPublico) {
    await ajustarStat(tema.autorId, 'temasPublicados', -1);
    await contabilizarTags(tema.tags, -1);
  }
  if (!estavaPublicado && virouPublico) {
    await ajustarStat(tema.autorId, 'temasPublicados', 1);
    await contabilizarTags(tema.tags, 1);
  }

  // Remoção definitiva devolve os assets; rejeição não, porque o autor ainda
  // pode corrigir e republicar.
  if (acao === 'remover') {
    await liberarAsset(tema.fundo?.assetId);
    await liberarAsset(tema.capaAssetId);
  }

  await notificarModeracao({
    userId: tema.autorId,
    aprovado: virouPublico,
    themeId: tema._id,
    motivo: virouPublico ? null : motivo
  });

  await auditar({
    atorId: moderador._id,
    acao: `moderou_tema_${acao}`,
    recurso: 'theme',
    recursoId: tema._id,
    antes,
    depois: { status: tema.status, motivoRejeicao: tema.motivoRejeicao },
    ipHash
  });

  return tema;
}

export async function moderarComentario({ comentario, motivo, moderador, ipHash }) {
  const antes = { deletedAt: comentario.deletedAt };

  comentario.deletedAt = new Date();
  await comentario.save();

  await Theme.updateOne({ _id: comentario.themeId }, { $inc: { 'metrics.comentarios': -1 } });

  await auditar({
    atorId: moderador._id,
    acao: 'moderou_comentario_remover',
    recurso: 'comment',
    recursoId: comentario._id,
    antes,
    depois: { deletedAt: comentario.deletedAt, motivo },
    ipHash
  });

  return comentario;
}

export async function alterarStatusDeUsuario({ usuario, status, motivo, moderador, ipHash }) {
  if (String(usuario._id) === String(moderador._id)) {
    throw ApiError.invalido('NAO_PODE_MODERAR_A_SI', 'Você não pode alterar o status da própria conta.');
  }
  if (usuario.papel === 'admin' && moderador.papel !== 'admin') {
    throw ApiError.semPermissao('Só um admin pode alterar o status de outro admin.');
  }

  const antes = { status: usuario.status };
  usuario.status = status;
  await usuario.save();

  // Suspender ou banir sem derrubar a sessão deixaria a pessoa agindo até o
  // access token de 15 min expirar.
  if (status !== 'ativo') await revogarTodasAsSessoes(usuario._id);

  await auditar({
    atorId: moderador._id,
    acao: `status_usuario_${status}`,
    recurso: 'user',
    recursoId: usuario._id,
    antes,
    depois: { status, motivo },
    ipHash
  });

  return usuario;
}

// Fecha todas as denúncias abertas sobre um alvo de uma vez — resolver o
// conteúdo resolve a fila que apontava para ele.
export async function encerrarDenunciasDoAlvo({ tipoAlvo, alvoId, moderador, resolucao }) {
  const r = await Report.updateMany(
    { tipoAlvo, alvoId, status: mongoose.trusted({ $in: ['aberto', 'analisando'] }) },
    { $set: { status: 'resolvido', resolvidoPor: moderador._id, resolucao } }
  );
  return r.modifiedCount;
}

// Denúncia acumulada em comentário é sinal para a fila de moderação.
export async function marcarComentarioDenunciado(commentId) {
  await Comment.updateOne({ _id: commentId }, { $inc: { reportadoCount: 1 } });
}
