import { ApiClient } from '../ApiClient';

function comQuery(base, params) {
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params ?? {})) {
    if (valor === undefined || valor === null || valor === '') continue;
    busca.set(chave, Array.isArray(valor) ? valor.join(',') : String(valor));
  }
  const texto = busca.toString();
  return texto ? `${base}?${texto}` : base;
}

export const TemasApi = {
  // Devolve { dados, meta } — o cursor da próxima página vive no meta.
  feed: (filtros) => ApiClient.lista(comQuery('/feed', filtros)),
  tags: (busca) => ApiClient.get(comQuery('/tags', { busca })),

  detalhe: (idOuSlug) => ApiClient.get(`/themes/${idOuSlug}`),
  relacionados: (id) => ApiClient.get(`/themes/${id}/relacionados`),

  criar: (dados) => ApiClient.post('/themes', dados),
  // Publica a config ATUAL do painel sem exigir que a pessoa remonte nada.
  importarDoPainel: (dados) => ApiClient.post('/themes/import', dados),

  atualizar: (id, dados) => ApiClient.patch(`/themes/${id}`, dados),
  publicar: (id) => ApiClient.patch(`/themes/${id}/publish`, {}),
  remover: (id) => ApiClient.del(`/themes/${id}`),

  // Baixa o manifest em JSON, que é o formato que o painel importa.
  manifest: (id) => ApiClient.get(`/themes/${id}/download?formato=json`),

  // O .avtheme é um ZIP: sai do fluxo do ApiClient (que espera JSON) e vai
  // direto para o navegador baixar.
  urlDoPacote: (id) => `${ApiClient.baseUrl}/themes/${id}/download`,

  // --- upload direto ao storage ---------------------------------------------
  assinarUpload: (tipo, papel = 'midia') => ApiClient.post('/uploads/assinar', { tipo, papel }),

  // O arquivo vai do browser para o Cloudinary/R2 SEM passar pela API — é o
  // que faz isso funcionar no Vercel, onde o corpo é cortado em 4,5 MB.
  enviarAoStorage(credencial, arquivo, aoProgredir) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      for (const [chave, valor] of Object.entries(credencial.campos ?? {})) {
        form.append(chave, String(valor));
      }
      form.append('file', arquivo);

      const req = new XMLHttpRequest();
      req.open(credencial.metodo ?? 'POST', credencial.url);

      // XMLHttpRequest e não fetch: só ele reporta progresso de upload.
      req.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) aoProgredir?.(Math.round((e.loaded / e.total) * 100));
      });

      req.addEventListener('load', () => {
        if (req.status >= 200 && req.status < 300) resolve(credencial.chave);
        else reject(new Error('O envio do arquivo falhou. Tente de novo.'));
      });
      req.addEventListener('error', () => reject(new Error('Sem conexão durante o envio do arquivo.')));

      req.send(form);
    });
  }
};
