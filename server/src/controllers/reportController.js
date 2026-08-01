import { Report } from '../models/Report.js';
import { Theme } from '../models/Theme.js';
import { Comment } from '../models/Comment.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder } from '../utils/resposta.js';
import { ipDaRequisicao, ipHash } from '../utils/ipHash.js';
import { auditar } from '../services/authService.js';
import { marcarComentarioDenunciado } from '../services/moderationService.js';

// Confirma que o alvo existe antes de abrir a denúncia: fila cheia de
// denúncia sobre coisa inexistente é fila inútil.
const LOCALIZADORES = {
  theme: (id) => Theme.findOne({ _id: id, deletedAt: null }).select('_id autorId').lean(),
  comment: (id) => Comment.findOne({ _id: id, deletedAt: null }).select('_id autorId').lean(),
  user: (id) => User.findOne({ _id: id, deletedAt: null }).select('_id').lean()
};

const NOME_DO_ALVO = { theme: 'Este tema', comment: 'Este comentário', user: 'Esta conta' };

// POST /reports
export const denunciar = asyncHandler(async (req, res) => {
  const { tipoAlvo, alvoId, motivo, detalhe } = req.body;

  const alvo = await LOCALIZADORES[tipoAlvo](alvoId);
  if (!alvo) {
    throw ApiError.naoEncontrado(
      'ALVO_NAO_ENCONTRADO',
      `${NOME_DO_ALVO[tipoAlvo]} não existe mais.`
    );
  }

  // Denunciar o próprio conteúdo não faz sentido e só suja a fila.
  if (alvo.autorId && String(alvo.autorId) === String(req.usuario._id)) {
    throw ApiError.invalido('NAO_PODE_DENUNCIAR_A_SI', 'Você não pode denunciar o próprio conteúdo.');
  }
  if (tipoAlvo === 'user' && String(alvo._id) === String(req.usuario._id)) {
    throw ApiError.invalido('NAO_PODE_DENUNCIAR_A_SI', 'Você não pode denunciar a própria conta.');
  }

  try {
    const denuncia = await Report.create({
      tipoAlvo,
      alvoId,
      denuncianteId: req.usuario._id,
      motivo,
      detalhe
    });

    if (tipoAlvo === 'comment') await marcarComentarioDenunciado(alvoId);

    await auditar({
      atorId: req.usuario._id,
      acao: 'denunciou',
      recurso: tipoAlvo,
      recursoId: alvoId,
      depois: { motivo },
      ipHash: ipHash(ipDaRequisicao(req))
    });

    return responder(
      res,
      {
        id: String(denuncia._id),
        status: denuncia.status,
        mensagem: 'Denúncia registrada. Nossa moderação vai analisar.'
      },
      { status: 201 }
    );
  } catch (erro) {
    // Índice único (denunciante, tipoAlvo, alvo): impede brigada inflando a fila.
    if (erro?.code === 11000) {
      throw ApiError.conflito(
        'DENUNCIA_JA_ENVIADA',
        'Você já denunciou este conteúdo. Nossa moderação está analisando.'
      );
    }
    throw erro;
  }
});
