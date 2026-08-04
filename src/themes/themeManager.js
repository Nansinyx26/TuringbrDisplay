// Tema do site. São dois: 'black' (padrão) e 'light'.
//
// Antes daqui saíam 60 paletas que repintavam o site inteiro por variáveis
// inline no <html>. Isso foi removido: a aparência do site agora vem só do CSS
// (black.css / light.css). As paletas coloridas continuam existindo onde fazem
// sentido — no tema da TELINHA e nos temas da comunidade —, não na interface.

export const TEMAS_DO_SITE = ['black', 'light'];

export const TEMA_PADRAO = 'black';

/**
 * Converte qualquer valor salvo para um tema válido.
 *
 * Configs gravadas por versões anteriores trazem ids como 'neon', 'matrix' ou
 * 'dracula'. Sem esta tradução o <html> ficaria com data-theme="neon", que não
 * casa com nenhum CSS, e o site subiria sem variável nenhuma — texto invisível.
 * Todo id antigo escuro cai no black; os dois claros conhecidos caem no light.
 */
export function normalizarTema(valor) {
  if (TEMAS_DO_SITE.includes(valor)) return valor;
  if (valor === 'paper-white' || valor === 'lab-white') return 'light';
  return TEMA_PADRAO;
}

export const themeManager = {
  TEMAS_DO_SITE,
  TEMA_PADRAO,
  normalizarTema,

  /** Grava o tema no <html>. Devolve o tema que de fato foi aplicado. */
  setTheme: (nome) => {
    const tema = normalizarTema(nome);
    document.documentElement.dataset.theme = tema;
    return tema;
  },

  /** O contrário do tema atual — é o que o botão da barra usa. */
  proximoTema: (atual) => (normalizarTema(atual) === 'light' ? 'black' : 'light'),

  /**
   * Limpa variáveis inline deixadas no <html> por versões antigas do painel.
   * Enquanto elas estiverem lá, ganham do CSS por especificidade e o site
   * continua com as cores do preset antigo mesmo depois da troca de tema.
   */
  limparVariaveisInline: () => {
    const root = document.documentElement;
    ['--primary', '--secondary', '--background', '--surface', '--card', '--text', '--border', '--radius']
      .forEach((prop) => root.style.removeProperty(prop));
  }
};
