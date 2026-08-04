import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Asset } from '../models/Asset.js';
import { ApiError } from '../utils/apiError.js';
import { driverAtual } from './storage/index.js';
import { LARGURA_TURZX, ALTURA_TURZX } from '../constants/dominio.js';

// Só estes três formatos viram fundo da telinha. A lista é conferida contra o
// que o PROVEDOR respondeu, nunca contra o que o cliente afirmou enviar.
export const MIMES_MIDIA = ['image/gif', 'video/mp4', 'video/webm'];
export const MIMES_CAPA = ['image/png', 'image/jpeg', 'image/webp'];

const TIPO_POR_MIME = {
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'image/png': 'imagem',
  'image/jpeg': 'imagem',
  'image/webp': 'imagem'
};

export const DURACAO_MAXIMA_MS = 30_000;
export const FRAMES_MAXIMOS_GIF = 300;

const mb = (n) => n * 1024 * 1024;

export function limiteDeBytes(papel) {
  return papel === 'capa' ? mb(env.MAX_CAPA_MB) : mb(env.MAX_UPLOAD_MB);
}

// --- assinatura -------------------------------------------------------------
export function assinarUpload({ ownerId, tipo, papel = 'midia' }) {
  const permitidos = papel === 'capa' ? MIMES_CAPA : MIMES_MIDIA;
  const tiposAceitos = permitidos.map((m) => TIPO_POR_MIME[m]);

  if (!tiposAceitos.includes(tipo)) {
    throw ApiError.invalido(
      'FORMATO_NAO_SUPORTADO',
      papel === 'capa'
        ? 'A capa precisa ser PNG, JPG ou WebP.'
        : 'O fundo precisa ser GIF, MP4 ou WebM.'
    );
  }

  const bytesMaximos = limiteDeBytes(papel);
  const credencial = driverAtual().assinarUpload({ ownerId, tipo, bytesMaximos });

  return { ...credencial, bytesMaximos, papel };
}

// --- validação da chave -----------------------------------------------------
// A chave é MINTADA aqui em assinarUpload, sempre com o id do dono dentro. Na
// confirmação, porém, ela volta pelo corpo da requisição (`assetRef`/`capaRef`,
// validados só como string de até 300 chars) — e nada conferia se era mesmo a
// chave de um envio daquela pessoa. Sem esta checagem, quem estiver logado
// consegue:
//   • registrar como seu o arquivo de OUTRO usuário, passando a chave dele;
//   • apagar o arquivo alheio do provedor, já que a recusa por mime/tamanho
//     chama remover(chave) logo em seguida;
//   • com STORAGE_DRIVER=local, escapar da pasta uploads/ por `..` — o driver
//     resolve a chave direto contra a raiz, então unlink() atingia qualquer
//     caminho do disco.
const CHAVE_VALIDA = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

export function validarChaveDoDono(chave, ownerId) {
  const valor = String(chave ?? '');
  const segmentos = valor.split('/');

  const formatoOk =
    valor.length > 0 &&
    valor.length <= 300 &&
    CHAVE_VALIDA.test(valor) &&
    !segmentos.includes('..') &&
    !segmentos.includes('');

  // Todo driver põe o id do dono como um segmento (local: `<id>/…`; cloudinary
  // e s3: `auravision/<id>/…`). Exigir esse segmento amarra a chave a quem está
  // pedindo sem o mediaService precisar saber de qual driver ela veio.
  const doDono = segmentos.includes(String(ownerId));

  if (!formatoOk || !doDono) {
    throw ApiError.invalido(
      'CHAVE_DE_UPLOAD_INVALIDA',
      'Esta referência de arquivo não corresponde a um envio seu. Envie o arquivo de novo.'
    );
  }

  return valor;
}

// --- confirmação e criação do Asset ----------------------------------------
// O cliente manda só a chave que o storage devolveu. Tudo o que vira Asset é
// lido do provedor.
export async function confirmarERegistrar({ ownerId, chave: chaveBruta, tipo, papel = 'midia' }) {
  // Antes de qualquer ida ao provedor: chave que não é deste dono nem chega lá.
  const chave = validarChaveDoDono(chaveBruta, ownerId);

  // Falha do provedor não pode virar 500: chave inventada pelo cliente é erro
  // dele, não nosso. Cada driver pode falhar de um jeito, então normalizamos
  // aqui em vez de confiar que todos lancem ApiError.
  const info = await driverAtual()
    .confirmarUpload({ chave, tipo })
    .catch((erro) => {
      if (erro instanceof ApiError) throw erro;
      throw ApiError.invalido(
        'UPLOAD_NAO_ENCONTRADO',
        'Não encontramos o arquivo enviado. Tente enviar de novo.'
      );
    });

  const mime = info.mime ?? mimeDeTipo(tipo);
  const permitidos = papel === 'capa' ? MIMES_CAPA : MIMES_MIDIA;

  if (!permitidos.includes(mime)) {
    await driverAtual().remover(chave, tipo);
    throw ApiError.invalido(
      'FORMATO_NAO_SUPORTADO',
      `O arquivo enviado é ${mime}, que não é aceito aqui.`
    );
  }

  const limite = limiteDeBytes(papel);
  if (info.bytes > limite) {
    await driverAtual().remover(chave, tipo);
    throw ApiError.invalido(
      'ARQUIVO_MUITO_GRANDE',
      `O arquivo tem ${(info.bytes / 1024 / 1024).toFixed(1)} MB e o limite é ${limite / 1024 / 1024} MB.`
    );
  }

  if (info.duracaoMs && info.duracaoMs > DURACAO_MAXIMA_MS) {
    await driverAtual().remover(chave, tipo);
    throw ApiError.invalido(
      'VIDEO_MUITO_LONGO',
      `O vídeo tem ${Math.round(info.duracaoMs / 1000)}s e o limite é 30s.`
    );
  }

  if (tipo === 'gif' && info.frames && info.frames > FRAMES_MAXIMOS_GIF) {
    await driverAtual().remover(chave, tipo);
    throw ApiError.invalido(
      'GIF_COM_MUITOS_QUADROS',
      `O GIF tem ${info.frames} quadros e o limite é ${FRAMES_MAXIMOS_GIF}.`
    );
  }

  const avisos = [];
  // Resolução diferente NÃO rejeita: a telinha é 480×320 e o CDN normaliza com
  // c_fill. Só registramos para o front poder avisar quem publicou.
  if (info.largura && info.altura && (info.largura !== LARGURA_TURZX || info.altura !== ALTURA_TURZX)) {
    avisos.push('resolucao_divergente');
  }
  if (!info.largura) avisos.push('dimensao_desconhecida');

  // Dedupe: o mesmo arquivo do mesmo dono reaproveita o Asset e só incrementa
  // o refcount. O hash é o etag do provedor.
  if (info.hash) {
    const existente = await Asset.findOne({ ownerId, hashSha256: info.hash });
    if (existente) {
      // O objeto recém-enviado é duplicata: some do storage.
      if (existente.chave !== chave) await driverAtual().remover(chave, tipo);
      existente.usadoPor += 1;
      await existente.save();
      return existente;
    }
  }

  return Asset.create({
    ownerId,
    tipo: TIPO_POR_MIME[mime] ?? tipo,
    provider: driverAtual().nome,
    chave: info.chave ?? chave,
    mime,
    bytes: info.bytes,
    largura: info.largura,
    altura: info.altura,
    duracaoMs: info.duracaoMs,
    hashSha256: info.hash ?? `sem-hash-${chave}`,
    usadoPor: 1,
    avisos
  });
}

function mimeDeTipo(tipo) {
  return (
    { gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', imagem: 'image/webp' }[tipo] ?? null
  );
}

// --- URLs de entrega --------------------------------------------------------
// Montadas na LEITURA. O Asset guarda a chave, não a URL: URL pronta amarra o
// documento ao provedor e ao token de analytics que o SDK anexa.
export function urlsDoAsset(asset) {
  if (!asset) return null;
  const driver = driverAtual();

  return {
    id: String(asset._id ?? asset.id),
    tipo: asset.tipo,
    mime: asset.mime,
    bytes: asset.bytes,
    largura: asset.largura,
    altura: asset.altura,
    duracaoMs: asset.duracaoMs,
    avisos: asset.avisos ?? [],
    url: driver.urlPublica(asset.chave, { tipo: asset.tipo }),
    // As duas únicas variantes: fixar o conjunto evita queimar créditos de
    // transformação com tamanho arbitrário vindo de query string.
    url480: driver.urlPublica(asset.chave, { largura: 480, altura: 320, tipo: asset.tipo }),
    url240: driver.urlPublica(asset.chave, { largura: 240, altura: 160, tipo: asset.tipo })
  };
}

// --- refcount ---------------------------------------------------------------
// O binário só some do storage quando nenhum tema aponta mais para ele.
export async function liberarAsset(assetId) {
  if (!assetId) return;

  const asset = await Asset.findById(assetId);
  if (!asset) return;

  asset.usadoPor = Math.max(0, asset.usadoPor - 1);
  await asset.save();

  if (asset.usadoPor === 0) {
    await driverAtual().remover(asset.chave, asset.tipo);
    await Asset.deleteOne({ _id: asset._id });
  }
}

export async function reservarAsset(assetId) {
  if (!assetId) return;
  await Asset.updateOne({ _id: assetId }, { $inc: { usadoPor: 1 } });
}

// Carrega os assets de uma página de temas em UMA query — nada de N+1 com o
// teto de 100 ops/s do M0.
export async function carregarAssets(ids) {
  const limpos = ids.filter(Boolean).map(String);
  if (limpos.length === 0) return new Map();

  const assets = await Asset.find({
    _id: mongoose.trusted({ $in: limpos.map((id) => new mongoose.Types.ObjectId(id)) })
  }).lean();

  return new Map(assets.map((a) => [String(a._id), a]));
}
