import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';

import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { driverAtual } from '../services/storage/index.js';
import { confirmarERegistrar, MIMES_MIDIA, MIMES_CAPA, limiteDeBytes } from '../services/mediaService.js';

// FALLBACK de desenvolvimento (UPLOAD_DIRECT=false). O caminho principal é o
// upload assinado direto para o storage — no Vercel a infraestrutura corta o
// corpo da requisição em 4,5 MB e não há configuração que mude isso.
//
// Memória e não disco: os dois hosts têm disco efêmero.
const emMemoria = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: limiteDeBytes('midia'), files: 2 }
});

export const receberMultipart = emMemoria.fields([
  { name: 'midia', maxCount: 1 },
  { name: 'capa', maxCount: 1 }
]);

// A extensão e o Content-Type vêm do cliente e mentem. Os magic bytes não.
export async function tipoRealDoArquivo(buffer) {
  const detectado = await fileTypeFromBuffer(buffer);
  return detectado?.mime ?? null;
}

async function validarEEnviar({ arquivo, ownerId, papel }) {
  const permitidos = papel === 'capa' ? MIMES_CAPA : MIMES_MIDIA;
  const mimeReal = await tipoRealDoArquivo(arquivo.buffer);

  if (!mimeReal || !permitidos.includes(mimeReal)) {
    throw ApiError.invalido(
      'FORMATO_NAO_SUPORTADO',
      `O arquivo "${arquivo.originalname}" não é ${papel === 'capa' ? 'PNG, JPG ou WebP' : 'GIF, MP4 ou WebM'} de verdade. ` +
        'Trocar a extensão do arquivo não muda o conteúdo dele.'
    );
  }

  const limite = limiteDeBytes(papel);
  if (arquivo.size > limite) {
    throw ApiError.invalido(
      'ARQUIVO_MUITO_GRANDE',
      `O arquivo tem ${(arquivo.size / 1024 / 1024).toFixed(1)} MB e o limite é ${limite / 1024 / 1024} MB.`
    );
  }

  const tipo = { 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' }[mimeReal] ?? 'imagem';
  const enviado = await driverAtual().enviarBuffer({
    ownerId,
    buffer: arquivo.buffer,
    tipo,
    mime: mimeReal
  });

  return confirmarERegistrar({ ownerId, chave: enviado.chave, tipo, papel });
}

// Converte o multipart em `assetRef`, para o controller de tema seguir com o
// mesmo caminho do upload direto.
export const processarMultipart = asyncHandler(async (req, _res, next) => {
  if (env.UPLOAD_DIRECT) {
    throw new ApiError(
      409,
      'UPLOAD_DIRETO_ATIVO',
      'Esta instalação usa upload direto para o storage. Peça a credencial em /uploads/assinar.'
    );
  }

  const ownerId = String(req.usuario._id);

  // O JSON vem como string no campo `dados` do formulário.
  if (typeof req.body?.dados === 'string') {
    try {
      req.body = { ...JSON.parse(req.body.dados) };
    } catch {
      throw ApiError.invalido('JSON_INVALIDO', 'O campo "dados" não é um JSON válido.');
    }
  }

  const midia = req.files?.midia?.[0];
  const capa = req.files?.capa?.[0];

  if (midia) {
    const asset = await validarEEnviar({ arquivo: midia, ownerId, papel: 'midia' });
    req.body.fundo = { ...(req.body.fundo ?? {}), origem: 'upload', assetRef: asset.chave };
  }
  if (capa) {
    const asset = await validarEEnviar({ arquivo: capa, ownerId, papel: 'capa' });
    req.body.capaRef = asset.chave;
  }

  return next();
});

// Erro do multer não é ApiError: traduz para o envelope antes do handler geral.
export function traduzirErroDeUpload(erro, _req, _res, next) {
  if (erro instanceof multer.MulterError) {
    if (erro.code === 'LIMIT_FILE_SIZE') {
      return next(
        ApiError.invalido(
          'ARQUIVO_MUITO_GRANDE',
          `O arquivo passou do limite de ${env.MAX_UPLOAD_MB} MB.`
        )
      );
    }
    return next(ApiError.invalido('UPLOAD_INVALIDO', 'Não foi possível ler o arquivo enviado.'));
  }
  return next(erro);
}
