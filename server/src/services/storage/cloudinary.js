import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/apiError.js';

// O SDK lê CLOUDINARY_URL da env sozinho — nunca chamamos config() com
// credencial no código.
//
// analytics:false é obrigatório: por padrão o SDK anexa ?_a=<token> na URL, e
// esse token muda a cada versão do SDK. Guardar isso no banco quebraria cache
// de CDN e ETag a cada atualização de dependência.
const BASE = { secure: true, analytics: false };

const PASTA_RAIZ = 'auravision';

function exigirConfiguracao() {
  if (!env.CLOUDINARY_URL) {
    throw new ApiError(
      503,
      'STORAGE_NAO_CONFIGURADO',
      'O envio de mídia está indisponível no momento.'
    );
  }
}

// Vídeo e imagem têm endpoints diferentes no Cloudinary.
const recursoDe = (tipo) => (['mp4', 'webm'].includes(tipo) ? 'video' : 'image');

export const cloudinaryStorage = {
  nome: 'cloudinary',

  // Formatos que o Cloudinary aceita para cada papel. `allowed_formats` é
  // parâmetro assinável, então a recusa acontece no provedor.
  formatosPermitidos(tipo) {
    if (tipo === 'imagem') return 'png,jpg,jpeg,webp';
    if (tipo === 'mp4' || tipo === 'webm') return 'mp4,webm';
    return 'gif';
  },

  // Credencial assinada: o browser posta direto no Cloudinary. O public_id e a
  // pasta são decididos AQUI — o cliente não escolhe onde grava.
  //
  // Atenção: o Upload API do Cloudinary NÃO tem parâmetro de tamanho máximo por
  // requisição (isso só existe em upload preset). Assinar um `max_bytes`
  // inventado quebra a assinatura: o Cloudinary monta a string-a-assinar só com
  // os parâmetros que ele conhece e devolve "Invalid Signature". Então o teto
  // de bytes é conferido na confirmação (mediaService), que apaga o objeto se
  // vier acima do limite. `bytesMaximos` volta ao cliente só para o front poder
  // barrar antes de gastar a banda de quem publica.
  // bytesMaximos faz parte do contrato do adapter (o driver S3 usa), mas o
  // Cloudinary não aceita teto por requisição — daí o descarte explícito.
  assinarUpload({ ownerId, tipo, bytesMaximos: _bytesMaximos }) {
    exigirConfiguracao();

    const timestamp = Math.round(Date.now() / 1000);
    const publicId = `${PASTA_RAIZ}/${ownerId}/${timestamp}-${Math.random().toString(36).slice(2, 10)}`;
    const recurso = recursoDe(tipo);

    const parametros = {
      timestamp,
      public_id: publicId,
      allowed_formats: this.formatosPermitidos(tipo)
    };

    const assinatura = cloudinary.utils.api_sign_request(parametros, cloudinary.config().api_secret);

    return {
      provider: 'cloudinary',
      url: `https://api.cloudinary.com/v1_1/${cloudinary.config().cloud_name}/${recurso}/upload`,
      campos: {
        ...parametros,
        api_key: cloudinary.config().api_key,
        signature: assinatura
      },
      chave: publicId,
      // A assinatura do Cloudinary vale 1h; encurtamos para 5 min na aplicação.
      expiraEm: new Date(Date.now() + 5 * 60 * 1000).toISOString()
    };
  },

  // Nunca confiar no que o cliente diz ter enviado: perguntamos ao provedor.
  async confirmarUpload({ chave, tipo }) {
    exigirConfiguracao();

    const recurso = recursoDe(tipo);
    const info = await cloudinary.api
      .resource(chave, { resource_type: recurso })
      .catch(() => null);

    if (!info) {
      throw ApiError.invalido(
        'UPLOAD_NAO_ENCONTRADO',
        'Não encontramos o arquivo enviado. Tente enviar de novo.'
      );
    }

    return {
      chave: info.public_id,
      mime: `${recurso === 'video' ? 'video' : 'image'}/${info.format}`,
      formato: info.format,
      bytes: info.bytes,
      largura: info.width ?? null,
      altura: info.height ?? null,
      duracaoMs: info.duration ? Math.round(info.duration * 1000) : null,
      // etag do provedor vira o hash de dedupe do Asset.
      hash: info.etag ?? null,
      frames: info.pages ?? null
    };
  },

  // Upload pelo servidor — só o fallback de dev (UPLOAD_DIRECT=false) e o seed.
  async enviarBuffer({ ownerId, buffer, tipo }) {
    exigirConfiguracao();

    const recurso = recursoDe(tipo);
    const publicId = `${PASTA_RAIZ}/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const info = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ public_id: publicId, resource_type: recurso }, (erro, r) =>
          erro ? reject(erro) : resolve(r)
        )
        .end(buffer);
    });

    return {
      chave: info.public_id,
      mime: `${recurso === 'video' ? 'video' : 'image'}/${info.format}`,
      bytes: info.bytes,
      largura: info.width ?? null,
      altura: info.height ?? null,
      duracaoMs: info.duration ? Math.round(info.duration * 1000) : null,
      hash: info.etag ?? null
    };
  },

  // Thumb é URL de transformação, montada na leitura. Nada de sharp: no Vercel
  // ele pesa no limite de bundle e queima CPU da função.
  urlPublica(chave, { largura, altura, tipo } = {}) {
    const recurso = recursoDe(tipo);
    if (!largura) return cloudinary.url(chave, { ...BASE, resource_type: recurso });

    return cloudinary.url(chave, {
      ...BASE,
      resource_type: recurso,
      crop: 'fill',
      width: largura,
      height: altura,
      fetch_format: 'webp',
      quality: 82
    });
  },

  async remover(chave, tipo) {
    exigirConfiguracao();
    await cloudinary.uploader
      .destroy(chave, { resource_type: recursoDe(tipo) })
      .catch(() => null);
  }
};
