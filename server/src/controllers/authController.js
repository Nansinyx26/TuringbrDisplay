import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder } from '../utils/resposta.js';
import { ipDaRequisicao, ipHash } from '../utils/ipHash.js';
import { hashToken } from '../utils/tokens.js';
import { verificarIdToken } from '../services/googleService.js';
import {
  hashDeSenha,
  senhaConfere,
  emitirAccessToken,
  emitirRefreshToken,
  rotacionarRefreshToken,
  revogarRefreshToken,
  revogarTodasAsSessoes,
  registrarFalhaDeLogin,
  limparFalhasDeLogin,
  bloqueioRestanteMs,
  handleDisponivel,
  prepararVerificacaoDeEmail,
  prepararResetDeSenha,
  respostaDeSessao,
  limparCookieRefresh,
  lerRefreshDaRequisicao,
  perfilCompleto,
  auditar
} from '../services/authService.js';

const contexto = (req) => ({
  userAgent: req.headers['user-agent'],
  ipHash: ipHash(ipDaRequisicao(req))
});

// Resposta idêntica exista ou não a conta: senão o endpoint vira um oráculo
// que confirma quais e-mails estão cadastrados.
const RESPOSTA_NEUTRA = {
  mensagem: 'Se houver uma conta com esse e-mail, enviamos as instruções por lá.'
};

// --- cadastro ---------------------------------------------------------------
export const register = asyncHandler(async (req, res) => {
  const { nome, email, senha } = req.body;

  if (await User.exists({ email })) {
    throw ApiError.conflito(
      'EMAIL_JA_CADASTRADO',
      'Já existe uma conta com este e-mail. Tente entrar ou recuperar a senha.'
    );
  }

  // Sem SMTP configurado, exigir verificação trancaria todo mundo fora da
  // publicação. Com EXIGIR_VERIFICACAO_EMAIL=false a conta nasce verificada e
  // o freio contra spam passa a ser o limite de conta nova (3 temas e 10
  // comentários por dia nas primeiras 24h) mais o rate limit.
  const jaVerificado = !env.EXIGIR_VERIFICACAO_EMAIL;

  const usuario = await User.create({
    nome,
    email,
    handle: await handleDisponivel(nome),
    senhaHash: await hashDeSenha(senha),
    emailVerificado: jaVerificado,
    provedores: [{ provider: 'local', providerId: null }]
  });

  if (!jaVerificado) await prepararVerificacaoDeEmail(usuario);

  const ctx = contexto(req);
  const refresh = await emitirRefreshToken(usuario, ctx);
  await auditar({ atorId: usuario._id, acao: 'registro', recurso: 'user', recursoId: usuario._id, ipHash: ctx.ipHash });

  return responder(
    res,
    respostaDeSessao(res, { usuario, access: emitirAccessToken(usuario), refresh }),
    { status: 201 }
  );
});

// --- login local ------------------------------------------------------------
export const login = asyncHandler(async (req, res) => {
  const { email, senha } = req.body;

  const usuario = await User.findOne({ email }).select(
    '+senhaHash +seguranca.falhasLogin +seguranca.primeiraFalhaEm +seguranca.bloqueadoAte'
  );

  const credenciaisInvalidas = () =>
    new ApiError(401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos.');

  if (!usuario || usuario.deletedAt) throw credenciaisInvalidas();

  const restante = bloqueioRestanteMs(usuario);
  if (restante > 0) {
    throw new ApiError(
      429,
      'LOGIN_BLOQUEADO',
      `Muitas tentativas. Tente de novo em ${Math.ceil(restante / 1000)} segundos.`
    );
  }

  if (usuario.status === 'banido') throw ApiError.semPermissao('Esta conta foi banida.');

  if (!usuario.senhaHash) {
    throw new ApiError(
      409,
      'CONTA_SEM_SENHA',
      'Esta conta foi criada com o Google. Entre com o Google ou defina uma senha depois de entrar.'
    );
  }

  if (!(await senhaConfere(usuario.senhaHash, senha))) {
    await registrarFalhaDeLogin(usuario);
    throw credenciaisInvalidas();
  }

  await limparFalhasDeLogin(usuario._id);

  const ctx = contexto(req);
  const refresh = await emitirRefreshToken(usuario, ctx);
  await auditar({ atorId: usuario._id, acao: 'login_local', recurso: 'user', recursoId: usuario._id, ipHash: ctx.ipHash });

  return responder(res, respostaDeSessao(res, { usuario, access: emitirAccessToken(usuario), refresh }));
});

// --- login/cadastro com Google ---------------------------------------------
export const loginComGoogle = asyncHandler(async (req, res) => {
  const dadosGoogle = await verificarIdToken(req.body.credential);
  const ctx = contexto(req);

  let usuario = await User.findOne({ email: dadosGoogle.email });
  let acao = 'login_google';

  if (!usuario) {
    // E-mail novo: conta nasce verificada, sem senha.
    usuario = await User.create({
      nome: dadosGoogle.nome,
      email: dadosGoogle.email,
      handle: await handleDisponivel(dadosGoogle.nome),
      emailVerificado: true,
      senhaHash: null,
      avatarUrl: dadosGoogle.avatarUrl,
      provedores: [{ provider: 'google', providerId: dadosGoogle.providerId }]
    });
    acao = 'registro_google';
  } else if (!usuario.provedores.some((p) => p.provider === 'google')) {
    // E-mail já existe: só vincula se o Google garantir que o e-mail é dele.
    // Sem isso, quem criasse uma conta Google com e-mail alheio assumiria a
    // conta local de outra pessoa.
    if (!dadosGoogle.emailVerificado) {
      throw new ApiError(
        409,
        'GOOGLE_EMAIL_NAO_VERIFICADO',
        'O Google não confirmou este e-mail. Entre com e-mail e senha para vincular sua conta.'
      );
    }
    usuario.provedores.push({ provider: 'google', providerId: dadosGoogle.providerId });
    usuario.emailVerificado = true;
    if (!usuario.avatarUrl) usuario.avatarUrl = dadosGoogle.avatarUrl;
    await usuario.save();
    acao = 'vinculo_google';
  }

  if (usuario.deletedAt) throw new ApiError(401, 'CONTA_INDISPONIVEL', 'Esta conta não está disponível.');
  if (usuario.status === 'banido') throw ApiError.semPermissao('Esta conta foi banida.');

  await limparFalhasDeLogin(usuario._id);
  const refresh = await emitirRefreshToken(usuario, ctx);
  await auditar({ atorId: usuario._id, acao, recurso: 'user', recursoId: usuario._id, ipHash: ctx.ipHash });

  return responder(res, respostaDeSessao(res, { usuario, access: emitirAccessToken(usuario), refresh }));
});

export const vincularGoogle = asyncHandler(async (req, res) => {
  const dadosGoogle = await verificarIdToken(req.body.credential);
  const usuario = req.usuario;

  if (dadosGoogle.email !== usuario.email) {
    throw ApiError.conflito(
      'GOOGLE_EMAIL_DIFERENTE',
      'A conta do Google usa outro e-mail. Entre com a conta Google do mesmo e-mail.'
    );
  }

  const jaUsado = await User.findOne({
    'provedores.provider': 'google',
    'provedores.providerId': dadosGoogle.providerId,
    _id: mongoose.trusted({ $ne: usuario._id })
  });
  if (jaUsado) {
    throw ApiError.conflito('GOOGLE_JA_VINCULADO', 'Esta conta do Google já está ligada a outro perfil.');
  }

  if (!usuario.provedores.some((p) => p.provider === 'google')) {
    usuario.provedores.push({ provider: 'google', providerId: dadosGoogle.providerId });
    usuario.emailVerificado = true;
    await usuario.save();
  }

  await auditar({ atorId: usuario._id, acao: 'vinculo_google', recurso: 'user', recursoId: usuario._id, ipHash: ipHash(ipDaRequisicao(req)) });
  return responder(res, { usuario: perfilCompleto(usuario) });
});

export const desvincularGoogle = asyncHandler(async (req, res) => {
  const usuario = await User.findById(req.usuario._id).select('+senhaHash');

  // Sem senha local, desvincular deixaria a conta sem nenhuma forma de entrar.
  if (!usuario.senhaHash) {
    throw ApiError.conflito(
      'SEM_OUTRO_METODO_DE_ACESSO',
      'Defina uma senha antes de desvincular o Google — senão você ficaria sem como entrar.'
    );
  }

  usuario.provedores = usuario.provedores.filter((p) => p.provider !== 'google');
  await usuario.save();

  await auditar({ atorId: usuario._id, acao: 'desvinculo_google', recurso: 'user', recursoId: usuario._id, ipHash: ipHash(ipDaRequisicao(req)) });
  return responder(res, { usuario: perfilCompleto(usuario) });
});

export const definirSenha = asyncHandler(async (req, res) => {
  const usuario = await User.findById(req.usuario._id).select('+senhaHash');

  if (usuario.senhaHash) {
    if (!req.body.senhaAtual) {
      throw ApiError.invalido('SENHA_ATUAL_OBRIGATORIA', 'Informe sua senha atual para trocá-la.');
    }
    if (!(await senhaConfere(usuario.senhaHash, req.body.senhaAtual))) {
      throw new ApiError(401, 'SENHA_ATUAL_INCORRETA', 'A senha atual está incorreta.');
    }
  }

  usuario.senhaHash = await hashDeSenha(req.body.senha);
  if (!usuario.provedores.some((p) => p.provider === 'local')) {
    usuario.provedores.push({ provider: 'local', providerId: null });
  }
  await usuario.save();

  // Trocar senha derruba as outras sessões; a atual continua valendo.
  await revogarTodasAsSessoes(usuario._id);
  const ctx = contexto(req);
  const refresh = await emitirRefreshToken(usuario, ctx);
  await auditar({ atorId: usuario._id, acao: 'definiu_senha', recurso: 'user', recursoId: usuario._id, ipHash: ctx.ipHash });

  return responder(res, respostaDeSessao(res, { usuario, access: emitirAccessToken(usuario), refresh }));
});

// --- sessão -----------------------------------------------------------------
export const refresh = asyncHandler(async (req, res) => {
  const atual = lerRefreshDaRequisicao(req);
  if (!atual) {
    throw new ApiError(401, 'REFRESH_AUSENTE', 'Sessão não encontrada. Entre de novo.');
  }

  const { usuario, access, refresh: novo } = await rotacionarRefreshToken(atual, contexto(req));
  return responder(res, respostaDeSessao(res, { usuario, access, refresh: novo }));
});

export const logout = asyncHandler(async (req, res) => {
  await revogarRefreshToken(lerRefreshDaRequisicao(req));
  limparCookieRefresh(res);
  return responder(res, { mensagem: 'Sessão encerrada.' });
});

export const logoutAll = asyncHandler(async (req, res) => {
  const quantas = await revogarTodasAsSessoes(req.usuario._id);
  limparCookieRefresh(res);
  return responder(res, { mensagem: 'Todas as sessões foram encerradas.', sessoesEncerradas: quantas });
});

export const me = asyncHandler(async (req, res) => {
  const usuario = await User.findById(req.usuario._id).select('+senhaHash');
  return responder(res, { usuario: perfilCompleto(usuario) });
});

// --- verificação de e-mail --------------------------------------------------
export const verificarEmail = asyncHandler(async (req, res) => {
  // mongoose.trusted() é obrigatório: com sanitizeFilter ligado, um operador
  // montado por nós vira { $eq: { $gt: … } } e estoura CastError.
  const usuario = await User.findOne({
    'verificacao.tokenHash': hashToken(req.body.token),
    'verificacao.expiraEm': mongoose.trusted({ $gt: new Date() })
  });

  if (!usuario) {
    throw ApiError.invalido(
      'TOKEN_VERIFICACAO_INVALIDO',
      'Este link de verificação é inválido ou expirou. Peça um novo.'
    );
  }

  usuario.emailVerificado = true;
  usuario.verificacao = { tokenHash: null, expiraEm: null, enviadoEm: usuario.verificacao?.enviadoEm ?? null };
  await usuario.save();

  return responder(res, { usuario: perfilCompleto(usuario), mensagem: 'E-mail confirmado! Agora você pode publicar temas.' });
});

export const reenviarVerificacao = asyncHandler(async (req, res) => {
  const usuario = await User.findOne({ email: req.body.email });

  // Neutro de propósito, mesmo já verificado ou inexistente.
  if (usuario && !usuario.emailVerificado && !usuario.deletedAt) {
    await prepararVerificacaoDeEmail(usuario);
  }
  return responder(res, RESPOSTA_NEUTRA);
});

// --- recuperação de senha ---------------------------------------------------
export const esqueciSenha = asyncHandler(async (req, res) => {
  const usuario = await User.findOne({ email: req.body.email });
  if (usuario && !usuario.deletedAt && usuario.status !== 'banido') {
    await prepararResetDeSenha(usuario);
  }
  return responder(res, RESPOSTA_NEUTRA);
});

export const redefinirSenha = asyncHandler(async (req, res) => {
  const usuario = await User.findOne({
    'reset.tokenHash': hashToken(req.body.token),
    'reset.expiraEm': mongoose.trusted({ $gt: new Date() })
  }).select('+senhaHash');

  if (!usuario) {
    throw ApiError.invalido(
      'TOKEN_RESET_INVALIDO',
      'Este link de redefinição é inválido, já foi usado ou expirou. Peça um novo.'
    );
  }

  usuario.senhaHash = await hashDeSenha(req.body.senha);
  // Uso único: o token morre aqui.
  usuario.reset = { tokenHash: null, expiraEm: null };
  if (!usuario.provedores.some((p) => p.provider === 'local')) {
    usuario.provedores.push({ provider: 'local', providerId: null });
  }
  usuario.seguranca = { falhasLogin: 0, primeiraFalhaEm: null, bloqueadoAte: null };
  await usuario.save();

  // Quem redefine senha pode estar expulsando um invasor: derruba tudo.
  await revogarTodasAsSessoes(usuario._id);

  const ctx = contexto(req);
  const novoRefresh = await emitirRefreshToken(usuario, ctx);
  await auditar({ atorId: usuario._id, acao: 'reset_senha', recurso: 'user', recursoId: usuario._id, ipHash: ctx.ipHash });

  return responder(
    res,
    respostaDeSessao(res, { usuario, access: emitirAccessToken(usuario), refresh: novoRefresh })
  );
});
