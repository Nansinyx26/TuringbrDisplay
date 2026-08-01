import mongoose from 'mongoose';
import { ApiError } from './apiError.js';

// Paginação por cursor, nunca por skip: `skip` grande obriga o Mongo a
// percorrer e descartar tudo o que veio antes, e o M0 não tem fôlego para isso.
//
// O cursor carrega o par (valor da ordenação, _id). O _id é o desempate que
// garante ordem total — sem ele, dois temas com o mesmo hotScore poderiam
// aparecer duas vezes ou sumir entre uma página e outra.

export function codificarCursor({ valor, id }) {
  const bruto = JSON.stringify({ v: valor instanceof Date ? valor.toISOString() : valor, i: String(id) });
  return Buffer.from(bruto, 'utf8').toString('base64url');
}

export function decodificarCursor(cursor) {
  if (!cursor) return null;

  try {
    const { v, i } = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (v === undefined || !mongoose.Types.ObjectId.isValid(i)) throw new Error('formato');
    return { valor: v, id: new mongoose.Types.ObjectId(i) };
  } catch {
    throw ApiError.invalido('CURSOR_INVALIDO', 'A paginação expirou. Recarregue a lista.');
  }
}

// Filtro "vem depois deste ponto" para ordenação decrescente.
//   (campo < valor) OU (campo = valor E _id < id)
export function filtroDepoisDe({ campo, valor, id }) {
  return {
    $or: [{ [campo]: { $lt: valor } }, { [campo]: valor, _id: { $lt: id } }]
  };
}

// Converte o valor do cursor para o tipo que o campo usa no banco: o JSON só
// tem string e número, mas `publicadoEm` é Date.
export function valorTipado(campo, valor) {
  if (campo === 'publicadoEm' || campo === 'createdAt') return new Date(valor);
  return valor;
}
