// Gera src/constants/ a partir do catálogo do FRONT, que é a fonte da verdade.
//
// Por que gerar em vez de importar direto: no Render e no Vercel o root do
// deploy é server/, então ../../src não existe em produção. E UserPreferences.js
// usa import.meta.env, que o Node não resolve. Os arquivos gerados são
// versionados; tests/catalogo.test.js falha se o front mudar e ninguém rodar
// este script.
//
//   node scripts/syncCatalog.mjs

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ_FRONT = resolve(AQUI, '../../src/services');
const DESTINO = resolve(AQUI, '../src/constants');

const CABECALHO = `// ARQUIVO GERADO — não edite à mão.
// Fonte: src/services/ do front  ·  Regerar: node scripts/syncCatalog.mjs
`;

// Recorta o miolo de um array literal exportado do arquivo.
function recortarBloco(fonte, abertura) {
  const inicio = fonte.indexOf(abertura);
  if (inicio === -1) throw new Error(`Bloco não encontrado: ${abertura}`);
  // Arrays multilinha fecham em "\n];"; os de uma linha só, em "];".
  const corpo = inicio + abertura.length;
  const fimMultilinha = fonte.indexOf('\n];', corpo);
  const fimLinhaUnica = fonte.indexOf('];', corpo);
  const fim = fimMultilinha === -1 ? fimLinhaUnica : Math.min(fimMultilinha, fimLinhaUnica);
  if (fim === -1) throw new Error(`Fim do bloco não encontrado: ${abertura}`);
  return fonte.slice(corpo, fim);
}

function extrairCampo(linha, campo) {
  const texto = new RegExp(`\\b${campo}:\\s*'([^']*)'`).exec(linha);
  if (texto) return texto[1];
  const numero = new RegExp(`\\b${campo}:\\s*(-?\\d+(?:\\.\\d+)?)`).exec(linha);
  if (numero) return Number(numero[1]);
  const booleano = new RegExp(`\\b${campo}:\\s*(true|false)`).exec(linha);
  if (booleano) return booleano[1] === 'true';
  return undefined;
}

function extrairListaDeStrings(fonte, abertura) {
  const bloco = recortarBloco(fonte, abertura);
  return [...bloco.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

// --- cenas nativas: mediaCatalog.js é ESM puro, dá para importar ------------
const { MEDIA_CATALOG, MEDIA_CATEGORIES } = await import(
  pathToFileURL(resolve(RAIZ_FRONT, 'mediaCatalog.js')).href
);

// --- widgets e modelos de HUD: UserPreferences.js precisa de extração -------
const prefs = await readFile(resolve(RAIZ_FRONT, 'UserPreferences.js'), 'utf8');

const blocoWidgets = recortarBloco(prefs, 'const WIDGET_DEFS = [');
const widgets = blocoWidgets
  .split('\n')
  .filter((l) => /^\s*\{\s*id:/.test(l))
  .map((linha, indice) => ({
    id: extrairCampo(linha, 'id'),
    nome: extrairCampo(linha, 'name'),
    categoria: extrairCampo(linha, 'category'),
    tipo: extrairCampo(linha, 'type'),
    // Mesma grade de fallback do front (WIDGET_LIBRARY), para a posição inicial
    // do widget bater com a que o painel usa.
    x: extrairCampo(linha, 'x') ?? 14 + (indice % 4) * 116,
    y: extrairCampo(linha, 'y') ?? 20 + (Math.floor(indice / 4) % 5) * 58,
    padrao: extrairCampo(linha, 'default') === true
  }));

// HUD_MODELS: pegar só o campo id de cada objeto.
const blocoHud = recortarBloco(prefs, 'export const HUD_MODELS = [');
const estilosHud = [...blocoHud.matchAll(/\bid:\s*'([^']+)'/g)].map((m) => m[1]);

const categoriasTema = extrairListaDeStrings(prefs, 'export const THEME_CATEGORIES = [').filter(
  (c) => c !== 'Todos'
);

// A categoria de um tema publicado é a união das categorias de paleta (painel)
// com as categorias de cena (mídia) — as duas aparecem no filtro do feed.
const categorias = [...new Set([...categoriasTema, ...MEDIA_CATEGORIES])];

if (widgets.length === 0 || estilosHud.length === 0) {
  throw new Error('Extração vazia — o formato de UserPreferences.js mudou.');
}
const semId = widgets.filter((w) => !w.id || !w.nome || !w.categoria);
if (semId.length) throw new Error(`Widgets sem campos obrigatórios: ${semId.length}`);

await mkdir(DESTINO, { recursive: true });

await writeFile(
  resolve(DESTINO, 'nativeScenes.js'),
  `${CABECALHO}
// As ${MEDIA_CATALOG.length} cenas do pacote nativo 480×320. Cada uma existe em três
// formatos dentro de /public do front: gifs/<id>.gif, videos/<id>.mp4, images/<id>.jpg.

export const CENAS_NATIVAS = ${JSON.stringify(
    MEDIA_CATALOG.map((c) => ({
      id: c.id,
      titulo: c.title,
      categoria: c.category,
      hud: c.hud,
      accent: c.accent
    })),
    null,
    2
  )};

export const CENAS_NATIVAS_POR_ID = Object.fromEntries(CENAS_NATIVAS.map((c) => [c.id, c]));
export const IDS_CENAS_NATIVAS = CENAS_NATIVAS.map((c) => c.id);
export const FORMATOS_NATIVOS = ['gif', 'mp4', 'jpg'];
`,
  'utf8'
);

await writeFile(
  resolve(DESTINO, 'hudWidgets.js'),
  `${CABECALHO}
// Os ${widgets.length} blocos da biblioteca de HUD do painel. O manifest de um tema
// liga/desliga por id e guarda a posição em pixels reais da tela 480×320.

export const WIDGETS_HUD = ${JSON.stringify(widgets, null, 2)};

export const IDS_WIDGETS = WIDGETS_HUD.map((w) => w.id);
export const IDS_WIDGETS_SET = new Set(IDS_WIDGETS);

// Layout inicial: exatamente os widgets que o painel já traz ligados.
export const LAYOUT_PADRAO = Object.fromEntries(WIDGETS_HUD.map((w) => [w.id, w.padrao]));
export const POSICOES_PADRAO = Object.fromEntries(WIDGETS_HUD.map((w) => [w.id, { x: w.x, y: w.y }]));

export const ESTILOS_HUD = ${JSON.stringify(estilosHud)};
export const CATEGORIAS_TEMA = ${JSON.stringify(categorias)};
`,
  'utf8'
);

console.log(`cenas nativas : ${MEDIA_CATALOG.length}`);
console.log(`widgets de HUD: ${widgets.length} (${widgets.filter((w) => w.padrao).length} ligados por padrão)`);
console.log(`estilos de HUD: ${estilosHud.join(', ')}`);
console.log(`categorias    : ${categorias.length} → ${categorias.join(', ')}`);
console.log(`escrito em    : ${DESTINO}`);
