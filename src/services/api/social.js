import { ApiClient } from '../ApiClient';

export const SocialApi = {
  // { dados, meta } — o cursor da próxima página vive no meta.
  comentarios: (temaId, cursor) =>
    ApiClient.lista(`/themes/${temaId}/comentarios${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`),

  comentar: (temaId, corpo, parentId = null) =>
    ApiClient.post(`/themes/${temaId}/comentarios`, { corpo, parentId }),

  editarComentario: (id, corpo) => ApiClient.patch(`/comentarios/${id}`, { corpo }),
  removerComentario: (id) => ApiClient.del(`/comentarios/${id}`),

  // Toggle: mandar o mesmo tipo de novo remove a reação.
  reagir: (temaId, tipo) => ApiClient.post(`/themes/${temaId}/reacoes`, { tipo }),

  favoritar: (temaId) => ApiClient.post(`/themes/${temaId}/favoritar`, {}),
  desfavoritar: (temaId) => ApiClient.del(`/themes/${temaId}/favoritar`),

  notificacoes: (naoLidas) => ApiClient.get(`/notificacoes${naoLidas ? '?naoLidas=true' : ''}`),
  marcarLida: (id) => ApiClient.patch(`/notificacoes/${id}/lida`, {}),
  marcarTodasLidas: () => ApiClient.patch('/notificacoes/lidas', {}),

  denunciar: (tipoAlvo, alvoId, motivo, detalhe) =>
    ApiClient.post('/reports', { tipoAlvo, alvoId, motivo, detalhe })
};

export const REACOES = [
  { tipo: 'like', emoji: '👍', rotulo: 'Curti' },
  { tipo: 'fire', emoji: '🔥', rotulo: 'Fogo' },
  { tipo: 'mind', emoji: '🤯', rotulo: 'Surpreendente' },
  { tipo: 'star', emoji: '⭐', rotulo: 'Favorito' },
  { tipo: 'rocket', emoji: '🚀', rotulo: 'Top' }
];
