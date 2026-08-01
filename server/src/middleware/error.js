import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/apiError.js';
import { responderErro } from '../utils/resposta.js';

// Traduz qualquer falha para o envelope de erro. Stack trace só no log — nunca
// no corpo da resposta.
// eslint-disable-next-line no-unused-vars
export function errorHandler(erro, req, res, _next) {
  const traduzido = traduzir(erro);

  const log = req.log ?? logger;
  if (traduzido.status >= 500) {
    log.error({ err: erro, dica: erro?.dica, rota: req.originalUrl }, 'Erro não tratado');
  } else {
    log.warn({ codigo: traduzido.codigo, rota: req.originalUrl }, traduzido.mensagem);
  }

  return responderErro(res, traduzido);
}

function traduzir(erro) {
  if (erro instanceof ApiError) {
    return {
      status: erro.status,
      codigo: erro.codigo,
      mensagem: erro.mensagem,
      detalhes: erro.detalhes
    };
  }

  if (erro instanceof ZodError) {
    return {
      status: 422,
      codigo: 'DADOS_INVALIDOS',
      mensagem: 'Alguns campos estão inválidos. Confira e tente de novo.',
      detalhes: erro.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message }))
    };
  }

  if (erro instanceof mongoose.Error.ValidationError) {
    return {
      status: 422,
      codigo: 'DADOS_INVALIDOS',
      mensagem: 'Alguns campos estão inválidos. Confira e tente de novo.',
      detalhes: Object.values(erro.errors).map((e) => ({ campo: e.path, mensagem: e.message }))
    };
  }

  if (erro instanceof mongoose.Error.CastError) {
    return {
      status: 400,
      codigo: 'IDENTIFICADOR_INVALIDO',
      mensagem: 'O identificador informado não é válido.',
      detalhes: []
    };
  }

  // Índice único violado
  if (erro?.code === 11000) {
    const campo = Object.keys(erro.keyPattern ?? {})[0] ?? 'registro';
    return {
      status: 409,
      codigo: 'REGISTRO_DUPLICADO',
      mensagem: `Já existe um registro com este valor em "${campo}".`,
      detalhes: []
    };
  }

  // JSON malformado no body (raise do body-parser)
  if (erro?.type === 'entity.parse.failed') {
    return {
      status: 400,
      codigo: 'JSON_INVALIDO',
      mensagem: 'O corpo da requisição não é um JSON válido.',
      detalhes: []
    };
  }

  if (erro?.type === 'entity.too.large') {
    return {
      status: 413,
      codigo: 'CORPO_MUITO_GRANDE',
      mensagem: 'O corpo da requisição excedeu o tamanho permitido (1 MB).',
      detalhes: []
    };
  }

  if (erro?.name === 'MongoServerSelectionError' || erro?.name === 'MongoNetworkError') {
    return {
      status: 503,
      codigo: 'BANCO_INDISPONIVEL',
      mensagem: 'O banco de dados está indisponível no momento. Tente novamente em instantes.',
      detalhes: []
    };
  }

  return {
    status: 500,
    codigo: 'ERRO_INTERNO',
    mensagem: 'Algo deu errado do nosso lado. Tente novamente em instantes.',
    // Em dev ajuda a depurar; em produção fica vazio.
    detalhes: env.ehProducao ? [] : [{ campo: null, mensagem: String(erro?.message ?? erro) }]
  };
}
