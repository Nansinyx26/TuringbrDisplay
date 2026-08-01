import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Theme } from '../models/Theme.js';
import { Comment } from '../models/Comment.js';
import { Bookmark } from '../models/Bookmark.js';
import { Reaction } from '../models/Reaction.js';
import { Asset } from '../models/Asset.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder, responderLista } from '../utils/resposta.js';
import { ipDaRequisicao, ipHash } from '../utils/ipHash.js';
import { verificarIdToken } from '../services/googleService.js';
import {
  senhaConfere,
  revogarTodasAsSessoes,
  limparCookieRefresh,
  perfilCompleto,
  auditar
} from '../services/authService.js';
import { STATUS_TEMA } from '../constants/dominio.js';

// Campos do card do feed. `manifest` inteiro só no detalhe do tema — a spec
// limita o tráfego de saída do M0 a 10 GB por semana.
const CAMPOS_CARD =
  'titulo slug categoria tags resolucao status visibilidade licenca oficial metrics hotScore publicadoEm createdAt fundo capaAssetId manifest.hud.style manifest.customColors';

// --- perfil público ---------------------------------------------------------
export const perfilPorHandle = asyncHandler(async (req, res) => {
  const usuario = await User.findOne({ handle: req.params.handle, deletedAt: null });
  if (!usuario || usuario.status === 'banido') {
    throw ApiError.naoEncontrado('PERFIL_NAO_ENCONTRADO', 'Perfil não encontrado.');
  }

  const temas = await Theme.find({
    autorId: usuario._id,
    status: 'publicado',
    visibilidade: 'publico',
    deletedAt: null
  })
    .select(CAMPOS_CARD)
    .sort({ publicadoEm: -1, _id: -1 })
    .limit(24)
    .lean();

  return responder(res, { usuario: usuario.perfilPublico(), temas });
});

// --- meu perfil -------------------------------------------------------------
export const atualizarMeuPerfil = asyncHandler(async (req, res) => {
  const usuario = await User.findById(req.usuario._id).select('+senhaHash');
  const antes = {};
  const depois = {};

  for (const campo of ['nome', 'bio', 'avatarUrl']) {
    if (req.body[campo] !== undefined) {
      antes[campo] = usuario[campo];
      usuario[campo] = req.body[campo];
      depois[campo] = req.body[campo];
    }
  }

  if (req.body.handle && req.body.handle !== usuario.handle) {
    // trusted(): sanitizeFilter ligado transformaria o $ne em $eq (ver README).
    if (await User.exists({ handle: req.body.handle, _id: mongoose.trusted({ $ne: usuario._id }) })) {
      throw ApiError.conflito('HANDLE_EM_USO', 'Este @ já está sendo usado por outra pessoa.');
    }
    antes.handle = usuario.handle;
    usuario.handle = req.body.handle;
    depois.handle = req.body.handle;
  }

  await usuario.save();
  await auditar({
    atorId: usuario._id,
    acao: 'atualizou_perfil',
    recurso: 'user',
    recursoId: usuario._id,
    antes,
    depois,
    ipHash: ipHash(ipDaRequisicao(req))
  });

  return responder(res, { usuario: perfilCompleto(usuario) });
});

// --- preferências: substitui o syncToDatabase() simulado do painel ----------
export const lerPreferencias = asyncHandler(async (req, res) => {
  const usuario = await User.findById(req.usuario._id).select('preferencias updatedAt');
  return responder(res, {
    preferencias: usuario.preferencias ?? null,
    atualizadoEm: usuario.updatedAt
  });
});

export const gravarPreferencias = asyncHandler(async (req, res) => {
  const usuario = await User.findByIdAndUpdate(
    req.usuario._id,
    { $set: { preferencias: req.body.preferencias } },
    { new: true, select: 'preferencias updatedAt' }
  );
  return responder(res, { preferencias: usuario.preferencias, atualizadoEm: usuario.updatedAt });
});

// --- minhas coisas ----------------------------------------------------------
export const meusTemas = asyncHandler(async (req, res) => {
  const filtro = { autorId: req.usuario._id, deletedAt: null };
  if (req.query.status) filtro.status = req.query.status;

  const temas = await Theme.find(filtro)
    .select(CAMPOS_CARD)
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  return responderLista(res, temas, { total: temas.length });
});

export const meusFavoritos = asyncHandler(async (req, res) => {
  const marcados = await Bookmark.find({ userId: req.usuario._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  // Duas queries fixas em vez de $lookup: o M0 tem teto de 100 ops/s.
  const temas = await Theme.find({
    _id: mongoose.trusted({ $in: marcados.map((b) => b.themeId) }),
    deletedAt: null
  })
    .select(CAMPOS_CARD)
    .lean();

  const porId = new Map(temas.map((t) => [String(t._id), t]));
  const ordenados = marcados.map((b) => porId.get(String(b.themeId))).filter(Boolean);

  return responderLista(res, ordenados, { total: ordenados.length });
});

// --- LGPD: exportar ---------------------------------------------------------
export const exportarMeusDados = asyncHandler(async (req, res) => {
  const id = req.usuario._id;

  const [usuario, temas, comentarios, favoritos, reacoes] = await Promise.all([
    User.findById(id).lean(),
    Theme.find({ autorId: id }).lean(),
    Comment.find({ autorId: id }).lean(),
    Bookmark.find({ userId: id }).lean(),
    Reaction.find({ userId: id }).lean()
  ]);

  // Nunca exportar material de autenticação, nem em hash.
  delete usuario.senhaHash;
  delete usuario.verificacao;
  delete usuario.reset;
  delete usuario.seguranca;

  res.setHeader('Content-Disposition', 'attachment; filename="auravision-meus-dados.json"');
  return responder(res, {
    geradoEm: new Date().toISOString(),
    usuario,
    temas,
    comentarios,
    favoritos,
    reacoes
  });
});

// --- LGPD: excluir conta ----------------------------------------------------
export const excluirMinhaConta = asyncHandler(async (req, res) => {
  const usuario = await User.findById(req.usuario._id).select('+senhaHash');
  const { senha, credential, temas: destinoDosTemas } = req.body;

  // Reautenticação obrigatória: um token roubado não pode apagar a conta.
  if (usuario.senhaHash) {
    if (!senha || !(await senhaConfere(usuario.senhaHash, senha))) {
      throw new ApiError(401, 'REAUTENTICACAO_NECESSARIA', 'Confirme sua senha para excluir a conta.');
    }
  } else {
    if (!credential) {
      throw new ApiError(
        401,
        'REAUTENTICACAO_NECESSARIA',
        'Entre de novo com o Google para confirmar a exclusão da conta.'
      );
    }
    const google = await verificarIdToken(credential);
    if (google.email !== usuario.email) {
      throw new ApiError(401, 'REAUTENTICACAO_NECESSARIA', 'A conta do Google não confere com a sua.');
    }
  }

  const meusTemasIds = (await Theme.find({ autorId: usuario._id }).select('_id fundo capaAssetId').lean());

  if (destinoDosTemas === 'remover') {
    await Theme.updateMany(
      { autorId: usuario._id },
      { $set: { deletedAt: new Date(), status: 'removido' } }
    );

    // Libera os assets: só somem do storage quando o refcount zera (Fase 3).
    const assetIds = meusTemasIds
      .flatMap((t) => [t.fundo?.assetId, t.capaAssetId])
      .filter(Boolean);
    if (assetIds.length) {
      await Asset.updateMany(
        { _id: mongoose.trusted({ $in: assetIds }), usadoPor: mongoose.trusted({ $gt: 0 }) },
        { $inc: { usadoPor: -1 } }
      );
    }
  }
  // 'manter_anonimo': os temas continuam publicados, mas o autor vira a conta
  // removida — o histórico da comunidade não some por causa de uma saída.

  // Comentários são anonimizados, não apagados: apagar quebraria as respostas
  // de outras pessoas na mesma thread.
  await Comment.updateMany({ autorId: usuario._id }, { $set: { mencoes: [] } });

  await Bookmark.deleteMany({ userId: usuario._id });
  await Reaction.deleteMany({ userId: usuario._id });
  await revogarTodasAsSessoes(usuario._id);

  const emailOriginal = usuario.email;
  const sufixo = String(usuario._id).slice(-8);

  // Anonimização: o documento fica para as chaves estrangeiras não quebrarem,
  // mas sem nenhum dado pessoal.
  usuario.set({
    nome: 'Conta removida',
    handle: `removido_${sufixo}`,
    email: `removido_${sufixo}@auravision.invalid`,
    avatarUrl: null,
    bio: '',
    senhaHash: null,
    provedores: [],
    preferencias: null,
    emailVerificado: false,
    status: 'ativo',
    deletedAt: new Date(),
    verificacao: { tokenHash: null, expiraEm: null, enviadoEm: null },
    reset: { tokenHash: null, expiraEm: null },
    seguranca: { falhasLogin: 0, primeiraFalhaEm: null, bloqueadoAte: null }
  });
  await usuario.save();

  await auditar({
    atorId: usuario._id,
    acao: 'excluiu_conta',
    recurso: 'user',
    recursoId: usuario._id,
    // Sem e-mail em claro no log de auditoria: só o domínio, para estatística.
    depois: { destinoDosTemas, dominio: emailOriginal.split('@')[1] },
    ipHash: ipHash(ipDaRequisicao(req))
  });

  limparCookieRefresh(res);
  return responder(res, {
    mensagem: 'Sua conta foi removida. Sentiremos sua falta!',
    temasRemovidos: destinoDosTemas === 'remover' ? meusTemasIds.length : 0
  });
});

export const STATUS_VALIDOS_FILTRO = STATUS_TEMA;
