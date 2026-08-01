import { randomBytes } from 'node:crypto';

// Sem dependência externa: normalize('NFD') resolve acento, que é o único caso
// que importa em pt-BR.
export function slugify(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

// Sufixo de 4 chars: torna o slug único sem precisar consultar o banco em loop.
export function sufixoAleatorio(tamanho = 4) {
  return randomBytes(8).toString('base64url').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, tamanho);
}

export function gerarSlug(titulo) {
  const base = slugify(titulo) || 'tema';
  return `${base}-${sufixoAleatorio()}`;
}

// Handle a partir do nome: [a-z0-9_], 3–20.
export function gerarHandle(nome) {
  const base = slugify(nome).replace(/-/g, '_').slice(0, 16) || 'usuario';
  const preenchido = base.length >= 3 ? base : `${base}_${sufixoAleatorio(3)}`;
  return preenchido.slice(0, 20);
}

export function normalizarTag(tag) {
  return slugify(tag).slice(0, 30);
}
