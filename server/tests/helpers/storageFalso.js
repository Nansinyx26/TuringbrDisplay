import { createHash } from 'node:crypto';

// Driver de storage em memória: a suíte não toca em rede nem em disco, e ainda
// assim exercita o mesmo contrato que o Cloudinary e o S3 implementam.
export function criarStorageFalso() {
  const objetos = new Map();

  const driver = {
    nome: 'cloudinary',
    objetos,

    assinarUpload({ ownerId, tipo, bytesMaximos }) {
      const chave = `auravision/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      return {
        provider: 'falso',
        url: 'https://storage.exemplo/upload',
        campos: { public_id: chave, signature: 'assinatura-falsa' },
        chave,
        bytesMaximos,
        tipo,
        expiraEm: new Date(Date.now() + 300_000).toISOString()
      };
    },

    async confirmarUpload({ chave }) {
      const objeto = objetos.get(chave);
      if (!objeto) return Promise.reject(new Error('nao encontrado'));
      return objeto;
    },

    async enviarBuffer({ ownerId, buffer, tipo, mime }) {
      const chave = `auravision/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const objeto = {
        chave,
        mime: mime ?? 'image/gif',
        bytes: buffer.length,
        largura: 480,
        altura: 320,
        duracaoMs: null,
        hash: createHash('sha256').update(buffer).digest('hex'),
        tipo
      };
      objetos.set(chave, objeto);
      return objeto;
    },

    urlPublica(chave, { largura, altura } = {}) {
      const transformacao = largura ? `/c_fill,w_${largura},h_${altura},f_webp` : '';
      return `https://cdn.exemplo${transformacao}/${chave}`;
    },

    async remover(chave) {
      objetos.delete(chave);
    }
  };

  // Simula o que o browser faria: postar o arquivo direto no storage.
  driver.simularUploadDoBrowser = (chave, atributos = {}) => {
    const objeto = {
      chave,
      mime: 'image/gif',
      bytes: 512_000,
      largura: 480,
      altura: 320,
      duracaoMs: null,
      hash: createHash('sha256').update(chave).digest('hex'),
      ...atributos
    };
    objetos.set(chave, objeto);
    return objeto;
  };

  return driver;
}
