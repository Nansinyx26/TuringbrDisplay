// Ordenação "em alta": mistura volume de interação com recência, no estilo do
// ranking do Reddit. Fórmula da seção 7 da spec.
//
// O termo de tempo (/45000) faz um tema novo nascer acima de um antigo com o
// mesmo engajamento — 45.000 segundos ≈ 12,5h para ganhar 1 ponto.

const EPOCH = new Date('2024-01-01T00:00:00Z').getTime();

export function calcularHotScore({
  downloads = 0,
  reacoes = 0,
  comentarios = 0,
  publicadoEm = null
} = {}) {
  const interacoes = downloads + reacoes + comentarios;
  const volume = Math.log10(Math.max(interacoes, 1));
  const peso = (downloads * 0.5 + reacoes * 0.3 + comentarios * 0.2) / 10;

  const referencia = publicadoEm ? new Date(publicadoEm).getTime() : Date.now();
  const idade = (referencia - EPOCH) / 1000 / 45000;

  return Number((volume + peso + idade).toFixed(6));
}

// Atalho a partir do documento de tema.
export function hotScoreDoTema(tema) {
  return calcularHotScore({
    downloads: tema?.metrics?.downloads ?? 0,
    reacoes: tema?.metrics?.reacoes ?? 0,
    comentarios: tema?.metrics?.comentarios ?? 0,
    publicadoEm: tema?.publicadoEm
  });
}
