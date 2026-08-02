// Tema Clássico — a cópia do layout do app original da telinha (35inchENG).
//
// O app original monta a tela sempre igual: três painéis empilhados (CPU, GPU e
// RAM), cada um com "uso grande à direita, clock/temperatura à esquerda e o
// NOME DA PEÇA embaixo"; abaixo deles as taxas de download e upload; no rodapé
// o clima e o relógio. Os nomes das peças são os slots `userDefine` — no
// original eles são preenchidos com o que o leitor de sensores achou
// (`CPU [#0]: AMD Ryzen 7 5700X` → "Ryzen 7 5700X").
//
// Aqui esse layout vira uma LISTA DE WIDGETS no mesmo formato que o montador de
// HUD produz. Assim o Painel Clássico não é um desenho morto: o manifesto sai
// igual ao das outras abas e o agente (`agent/`) desenha na telinha física sem
// precisar conhecer nada de "clássico".

import { screenSizeFor } from './UserPreferences';

// Estilos das barras de status (FrontStatuBarStyle / BackStatuBarStyle no
// original). `cor: false` = o seletor de cor fica desligado, como lá.
export const ESTILOS_BARRA_STATUS = [
  { id: 'corPersonalizada', nome: 'Cor personalizada', cor: true },
  { id: 'transparente', nome: 'Transparente', cor: false },
  { id: 'oculta', nome: 'Oculta', cor: false }
];

// Os slots de texto livre do original (userDefine1..4). Cada um nomeia uma peça
// e aparece embaixo do painel correspondente.
export const SLOTS_USER_DEFINE = [
  { id: 'userDefine1', nome: 'userDefine1', peca: 'CPU', exemplo: 'Ryzen 7 5700X' },
  { id: 'userDefine2', nome: 'userDefine2', peca: 'GPU', exemplo: 'GeForce RTX 5070' },
  { id: 'userDefine3', nome: 'userDefine3', peca: 'RAM', exemplo: 'XPG 32GB' },
  { id: 'userDefine4', nome: 'userDefine4', peca: 'Disco', exemplo: 'NVME SSD 1TB' }
];

export const BRILHO_MIN = 0;
export const BRILHO_MAX = 100;

/**
 * Monta os widgets do layout clássico para a área de desenho da rotação atual.
 *
 * As posições são calculadas a partir do tamanho da tela em vez de fixas: o
 * original só existe em pé (320×480), mas esta telinha também roda deitada
 * (480×320) e o mesmo layout precisa caber nas duas.
 *
 * @param {object} classico  config `classico` do painel
 * @param {number} rotacao   0/90/180/270 — como a telinha está montada
 * @returns {Array} widgets no formato do manifesto (id, type, field, label, …)
 */
export function montarWidgetsClassicos(classico = {}, rotacao = 0) {
  const tela = screenSizeFor(rotacao);
  const nomes = classico.nomes || {};
  const frente = classico.barraFrente?.cor || '#00e5ff';
  const destaque = classico.barraFundo?.cor && classico.barraFundo.cor !== '#000000'
    ? classico.barraFundo.cor
    : '#f2ff00';

  // Três painéis ocupam a metade de cima; taxas e rodapé, a de baixo.
  const margem = Math.round(tela.width * 0.05);
  const alturaPainel = Math.round(tela.height * 0.13);
  const passo = Math.round(alturaPainel * 1.35);
  const topo = Math.round(tela.height * 0.08);
  const colunaValor = Math.round(tela.width * 0.52);

  const painel = (indice, chave, sensorUso, sensorLado, campoLado, nomePeca) => {
    const y = topo + indice * passo;
    return [
      // Uso grande à direita — o "13% / 85% / 23%" do original.
      {
        id: `classico-${chave}-uso`,
        type: 'value',
        field: sensorUso,
        label: chave.toUpperCase(),
        color: frente,
        x: colunaValor,
        y
      },
      // Leitura secundária à esquerda (clock da CPU, VRAM da GPU, MB de RAM).
      {
        id: `classico-${chave}-lado`,
        type: 'value',
        field: campoLado,
        label: sensorLado,
        color: frente,
        x: margem,
        y
      },
      // Nome da peça — é aqui que o userDefine aparece.
      {
        id: `classico-${chave}-nome`,
        type: 'text',
        field: '',
        label: chave.toUpperCase(),
        text: nomePeca || chave.toUpperCase(),
        color: destaque,
        x: margem,
        y: y + Math.round(alturaPainel * 0.62)
      }
    ];
  };

  const rodape = topo + 3 * passo;
  const linhaAltura = Math.round(tela.height * 0.075);

  return [
    ...painel(0, 'cpu', 'cpuUsage', 'CPU TEMP', 'cpuTemp', nomes.userDefine1),
    ...painel(1, 'gpu', 'gpuUsage', 'GPU TEMP', 'gpuTemp', nomes.userDefine2),
    ...painel(2, 'ram', 'ramPercent', 'RAM GB', 'ramUsed', nomes.userDefine3),

    {
      id: 'classico-download',
      type: 'value',
      field: 'netDl',
      label: 'TAXA DE DOWNLOAD',
      color: frente,
      x: margem,
      y: rodape
    },
    {
      id: 'classico-upload',
      type: 'value',
      field: 'netUl',
      label: 'TAXA DE UPLOAD',
      color: frente,
      x: margem,
      y: rodape + linhaAltura
    },
    // Clima: texto fixo digitado pelo usuário. O app original chama a API do
    // QWeather com a cidade travada no AppConfig; aqui não há chamada externa —
    // é melhor um texto honesto que o usuário controla do que um clima de
    // outra cidade do outro lado do mundo.
    {
      id: 'classico-clima',
      type: 'text',
      field: '',
      label: 'CLIMA',
      text: classico.clima || '',
      color: destaque,
      x: margem,
      y: rodape + 2 * linhaAltura
    },
    {
      id: 'classico-relogio',
      type: 'clock',
      field: '',
      label: '',
      color: frente,
      x: colunaValor,
      y: rodape + 2 * linhaAltura
    }
  ];
}
