import { mkdir, writeFile, stat, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve, sep } from 'node:path';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/apiError.js';

// Driver de DESENVOLVIMENTO. Disco é proibido em produção: no Render é efêmero
// e no Vercel só existe /tmp, que some entre invocações. O env.js avisa no boot
// se alguém deixar STORAGE_DRIVER=local com NODE_ENV=production.
//
// Sem thumb gerada: a spec previa sharp aqui, mas 30 MB de binário nativo para
// um caso só de dev não se paga. A "thumb" é o próprio arquivo, e o front já
// desenha em 480×320.

const RAIZ = resolve(process.cwd(), 'uploads');

// `resolve` obedece `..`: uma chave como `../../.env` sai da pasta uploads/ e
// vira leitura (stat) ou remoção (unlink) de arquivo arbitrário do disco. O
// mediaService já recusa chave assim, mas este driver não pode depender disso —
// quem chamar remover() por outro caminho continua passando por aqui.
function caminhoDe(chave) {
  const destino = resolve(RAIZ, String(chave ?? ''));
  if (destino !== RAIZ && !destino.startsWith(RAIZ + sep)) {
    throw ApiError.invalido('CHAVE_DE_UPLOAD_INVALIDA', 'Referência de arquivo inválida.');
  }
  return destino;
}

function proibirEmProducao() {
  if (env.ehProducao) {
    throw new ApiError(
      503,
      'STORAGE_LOCAL_EM_PRODUCAO',
      'O armazenamento local não pode ser usado em produção.'
    );
  }
}

export const localStorage = {
  nome: 'local',

  // Sem storage externo não há para onde o browser postar: o fluxo direto cai
  // no fallback multipart, que é justamente o modo de dev.
  assinarUpload() {
    throw new ApiError(
      501,
      'UPLOAD_DIRETO_INDISPONIVEL',
      'O driver local não aceita upload direto. Use UPLOAD_DIRECT=false em desenvolvimento.'
    );
  },

  async confirmarUpload({ chave }) {
    proibirEmProducao();
    const info = await stat(caminhoDe(chave)).catch(() => null);
    if (!info) {
      throw ApiError.invalido('UPLOAD_NAO_ENCONTRADO', 'Não encontramos o arquivo enviado.');
    }
    return { chave, bytes: info.size, mime: null, largura: null, altura: null, hash: null };
  },

  async enviarBuffer({ ownerId, buffer, tipo }) {
    proibirEmProducao();

    const chave = `${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${tipo}`;
    const destino = caminhoDe(chave);
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, buffer);

    return {
      chave,
      mime: null,
      bytes: buffer.length,
      largura: null,
      altura: null,
      duracaoMs: null,
      hash: createHash('sha256').update(buffer).digest('hex')
    };
  },

  urlPublica(chave) {
    return `${env.API_URL}/uploads/${chave}`;
  },

  // O guarda de produção estava só na leitura e na escrita. Faltando aqui, um
  // deploy que esquecesse STORAGE_DRIVER=cloudinary ainda apagava do disco.
  async remover(chave) {
    proibirEmProducao();
    await unlink(caminhoDe(chave)).catch(() => null);
  }
};
