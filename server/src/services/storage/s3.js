import { createHash, createHmac } from 'node:crypto';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/apiError.js';

// S3 compatível (Cloudflare R2, Backblaze B2, MinIO). Assinatura SigV4 escrita
// à mão de propósito: o @aws-sdk/client-s3 são ~15 MB no bundle, e a única
// coisa que precisamos dele é uma URL pré-assinada.
//
// Sem transformação de imagem do lado do provedor: aqui a "thumb" é o próprio
// objeto. Quem quiser thumb com R2 põe um Worker ou o Cloudflare Images na
// frente — por isso o cloudinary é o driver padrão.

const REGIAO = 'auto';
const SERVICO = 's3';

function exigirConfiguracao() {
  if (!(env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY)) {
    throw new ApiError(503, 'STORAGE_NAO_CONFIGURADO', 'O envio de mídia está indisponível no momento.');
  }
}

const sha256 = (dado) => createHash('sha256').update(dado).digest('hex');
const hmac = (chave, dado) => createHmac('sha256', chave).update(dado).digest();

function chaveDeAssinatura(data) {
  const kData = hmac(`AWS4${env.S3_SECRET_KEY}`, data);
  const kRegiao = hmac(kData, REGIAO);
  const kServico = hmac(kRegiao, SERVICO);
  return hmac(kServico, 'aws4_request');
}

// PUT pré-assinado: o browser envia o arquivo direto para o bucket.
function urlPreAssinada({ chave, metodo = 'PUT', validadeSegundos = 300 }) {
  exigirConfiguracao();

  const url = new URL(`${env.S3_ENDPOINT.replace(/\/+$/, '')}/${env.S3_BUCKET}/${chave}`);
  const agora = new Date();
  const carimbo = `${agora.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`;
  const data = carimbo.slice(0, 8);
  const escopo = `${data}/${REGIAO}/${SERVICO}/aws4_request`;

  url.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  url.searchParams.set('X-Amz-Credential', `${env.S3_ACCESS_KEY}/${escopo}`);
  url.searchParams.set('X-Amz-Date', carimbo);
  url.searchParams.set('X-Amz-Expires', String(validadeSegundos));
  url.searchParams.set('X-Amz-SignedHeaders', 'host');

  const requisicaoCanonica = [
    metodo,
    url.pathname,
    url.searchParams.toString(),
    `host:${url.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD'
  ].join('\n');

  const paraAssinar = [
    'AWS4-HMAC-SHA256',
    carimbo,
    escopo,
    sha256(requisicaoCanonica)
  ].join('\n');

  const assinatura = createHmac('sha256', chaveDeAssinatura(data)).update(paraAssinar).digest('hex');
  url.searchParams.set('X-Amz-Signature', assinatura);

  return url.toString();
}

export const s3Storage = {
  nome: 's3',

  assinarUpload({ ownerId, tipo, bytesMaximos }) {
    const chave = `auravision/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${tipo}`;
    return {
      provider: 's3',
      // PUT direto no bucket, sem campos de formulário.
      url: urlPreAssinada({ chave }),
      metodo: 'PUT',
      campos: {},
      chave,
      bytesMaximos,
      expiraEm: new Date(Date.now() + 5 * 60 * 1000).toISOString()
    };
  },

  // HEAD no objeto: confirma que existe e devolve tamanho e etag.
  async confirmarUpload({ chave }) {
    exigirConfiguracao();

    const resposta = await fetch(urlPreAssinada({ chave, metodo: 'HEAD' }), { method: 'HEAD' });
    if (!resposta.ok) {
      throw ApiError.invalido(
        'UPLOAD_NAO_ENCONTRADO',
        'Não encontramos o arquivo enviado. Tente enviar de novo.'
      );
    }

    return {
      chave,
      mime: resposta.headers.get('content-type'),
      bytes: Number(resposta.headers.get('content-length') ?? 0),
      // S3 não devolve dimensão: o mediaService cai na informação declarada e
      // marca aviso de resolução quando não dá para conferir.
      largura: null,
      altura: null,
      duracaoMs: null,
      hash: resposta.headers.get('etag')?.replaceAll('"', '') ?? null
    };
  },

  async enviarBuffer({ ownerId, buffer, tipo, mime }) {
    const chave = `auravision/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${tipo}`;
    const resposta = await fetch(urlPreAssinada({ chave }), {
      method: 'PUT',
      body: buffer,
      headers: mime ? { 'Content-Type': mime } : undefined
    });

    if (!resposta.ok) {
      throw new ApiError(502, 'FALHA_NO_STORAGE', 'Não foi possível guardar o arquivo. Tente de novo.');
    }

    return {
      chave,
      mime,
      bytes: buffer.length,
      largura: null,
      altura: null,
      duracaoMs: null,
      hash: resposta.headers.get('etag')?.replaceAll('"', '') ?? sha256(buffer)
    };
  },

  urlPublica(chave) {
    return `${env.S3_ENDPOINT.replace(/\/+$/, '')}/${env.S3_BUCKET}/${chave}`;
  },

  async remover(chave) {
    await fetch(urlPreAssinada({ chave, metodo: 'DELETE' }), { method: 'DELETE' }).catch(() => null);
  }
};
