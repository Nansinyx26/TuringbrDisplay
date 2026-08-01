// Envelope único de resposta. Toda rota responde por aqui — o cliente nunca
// precisa adivinhar o formato.

export function responder(res, dados = {}, { status = 200, meta } = {}) {
  const corpo = { ok: true, dados };
  if (meta) corpo.meta = meta;
  return res.status(status).json(corpo);
}

export function responderLista(res, itens, { proximoCursor = null, total, status = 200 } = {}) {
  const meta = { proximoCursor };
  if (total !== undefined) meta.total = total;
  return res.status(status).json({ ok: true, dados: itens, meta });
}

export function responderErro(res, { status = 500, codigo, mensagem, detalhes = [] }) {
  return res.status(status).json({ ok: false, erro: { codigo, mensagem, detalhes } });
}
