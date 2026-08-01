// Smoke test de renderização: monta cada aba do painel fora do navegador para
// pegar crashes no caminho de render (props faltando, acesso a chave ausente).
// Uso: node tools/smoke.mjs

import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';

// --- stubs mínimos de browser usados durante o render ---
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(p);

const prefs = await load('/src/services/UserPreferences.js');
const { DEFAULT_PREFERENCES, PRESET_VIDEOS_DATABASE, READY_HUD_GIF_THEMES, HUD_MODELS } = prefs;

const App = (await load('/src/App.jsx')).default;
const { TurzxDisplayMode } = await load('/src/components/TurzxDisplayMode.jsx');
const { VideoSelector } = await load('/src/components/VideoSelector.jsx');
const { UploadPanel } = await load('/src/components/UploadPanel.jsx');
const { VideoControlsPanel } = await load('/src/components/VideoControlsPanel.jsx');
const { ThemePreview } = await load('/src/components/ThemePreview.jsx');
const { ThemeSelector } = await load('/src/components/ThemeSelector.jsx');
const { TurzxLink } = await load('/src/services/TurzxLink.js');
const { HudShowcasePage, HUD_ART_CATALOG, ART_GIF_MAP } = await load('/src/components/HudShowcasePage.jsx');
const { AuthProvider } = await load('/src/context/AuthContext.jsx');

// O painel inteiro roda dentro do AuthProvider (main.jsx). Componentes que
// usam useAuth precisam do mesmo embrulho aqui — renderizar sem ele quebra de
// proposito, e e assim que a gente descobre fiacao errada.
const comAuth = (elemento) => React.createElement(AuthProvider, null, elemento);

const noop = () => {};
let failures = 0;

function check(name, fn) {
  try {
    const html = fn();
    if (!html || html.length < 40) throw new Error('render vazio');
    console.log(`  OK   ${name.padEnd(34)} ${html.length} chars`);
    return html;
  } catch (err) {
    failures++;
    console.log(`  FAIL ${name}\n       ${err.message}`);
    return '';
  }
}

console.log('\n[1] Render de cada aba');
check('App (painel principal)', () => renderToString(comAuth(React.createElement(App))));

check('Modo Telinha / montador de HUD', () => renderToString(React.createElement(TurzxDisplayMode, {
  currentVideo: DEFAULT_PREFERENCES.video,
  hud: DEFAULT_PREFERENCES.hud,
  onChangeHudStyle: noop, onToggleHudWidget: noop, onToggleAutoSync: noop, onApplyVideo: noop
})));

check('Galeria', () => renderToString(React.createElement(VideoSelector, {
  videos: PRESET_VIDEOS_DATABASE, currentVideo: DEFAULT_PREFERENCES.video,
  favorites: DEFAULT_PREFERENCES.favorites, onApplyVideo: noop, onToggleFavorite: noop,
  onAddCustomVideo: noop, reducedMotion: false
})));

check('Upload', () => renderToString(comAuth(React.createElement(UploadPanel, { onApplyVideo: noop, onAddCustomVideo: noop }))));
check('Ajustes de vídeo', () => renderToString(React.createElement(VideoControlsPanel, {
  videoSettings: DEFAULT_PREFERENCES.video, onChange: noop, onReset: noop
})));
check('Editor de tema', () => renderToString(React.createElement(ThemePreview, {
  customColors: DEFAULT_PREFERENCES.customColors, onChangeColor: noop,
  onResetCustomColors: noop, onImportTheme: noop, fullConfig: DEFAULT_PREFERENCES
})));
check('Seletor de temas', () => renderToString(React.createElement(ThemeSelector, {
  currentTheme: 'dark', onSelectThemePreset: noop
})));
check('Arts & HUDs', () => renderToString(React.createElement(HudShowcasePage, {
  currentHudStyle: 'cyber', currentArtId: null,
  onChangeHudStyle: noop, onApplyHudArt: noop, onApplyVideo: noop, onNavigateToTurzxMode: noop
})));

console.log('\n[2] Regressão: config antiga no localStorage (sem `hud`/`accessibility`)');
store.set('video_theme_dashboard_config', JSON.stringify({
  theme: 'gamer',
  video: { id: 'antigo', title: 'Fundo de versão anterior', url: 'x.mp4', type: 'mp4' },
  favorites: ['x']
  // sem hud, sem accessibility, sem customColors, sem history
}));
check('App com config legada', () => renderToString(comAuth(React.createElement(App))));
store.clear();

console.log('\n[3] Cada modelo de HUD renderiza');
for (const model of HUD_MODELS) {
  check(`HUD ${model.id}`, () => renderToString(React.createElement(TurzxDisplayMode, {
    currentVideo: DEFAULT_PREFERENCES.video,
    hud: { ...DEFAULT_PREFERENCES.hud, style: model.id },
    onChangeHudStyle: noop, onToggleHudWidget: noop, onToggleAutoSync: noop, onApplyVideo: noop
  })));
}

console.log('\n[3b] Arte aplicada de Arts & HUDs chega na telinha');
check('Telinha com arte aplicada', () => renderToString(React.createElement(TurzxDisplayMode, {
  currentVideo: DEFAULT_PREFERENCES.video,
  hud: {
    ...DEFAULT_PREFERENCES.hud,
    style: HUD_ART_CATALOG[0].style,
    art: {
      id: HUD_ART_CATALOG[0].id,
      name: HUD_ART_CATALOG[0].name,
      style: HUD_ART_CATALOG[0].style,
      accent: HUD_ART_CATALOG[0].accent,
      secondary: HUD_ART_CATALOG[0].secondary
    }
  },
  onChangeHudStyle: noop, onToggleHudWidget: noop, onToggleAutoSync: noop, onApplyVideo: noop
})));

console.log('\n[4] Todos os blocos de HUD desligados (layout vazio não pode quebrar)');
check('HUD sem widgets', () => renderToString(React.createElement(TurzxDisplayMode, {
  currentVideo: DEFAULT_PREFERENCES.video,
  hud: { style: 'cyber', autoSync: false, layout: {} },
  onChangeHudStyle: noop, onToggleHudWidget: noop, onToggleAutoSync: noop, onApplyVideo: noop
})));

console.log('\n[5] Integridade do banco de mídia');
// Combos e artes referenciam a CENA (id do pacote), não a variante de formato.
const ids = new Set(PRESET_VIDEOS_DATABASE.map((v) => v.sceneId || v.id));
let bad = 0;
for (const v of PRESET_VIDEOS_DATABASE) {
  if (!/^\/(gifs|videos|images)\//.test(v.url)) {
    console.log(`  FAIL url não-local: ${v.id} -> ${v.url}`); bad++;
  }
  if (!v.previewUrl?.startsWith('/images/')) {
    console.log(`  FAIL prévia fora do pacote: ${v.id} -> ${v.previewUrl}`); bad++;
  }
}
// Os três formatos precisam existir para as 50 cenas.
const perFormat = { gif: 0, mp4: 0, jpg: 0 };
for (const v of PRESET_VIDEOS_DATABASE) perFormat[v.format] = (perFormat[v.format] || 0) + 1;
if (new Set(Object.values(perFormat)).size !== 1) {
  console.log(`  FAIL formatos desbalanceados: ${JSON.stringify(perFormat)}`); bad++;
}
for (const c of READY_HUD_GIF_THEMES) {
  if (!ids.has(c.gifId)) { console.log(`  FAIL combo "${c.id}" aponta pro GIF inexistente "${c.gifId}"`); bad++; }
  if (!c.gifUrl) { console.log(`  FAIL combo "${c.id}" sem gifUrl`); bad++; }
}
for (const t of prefs.PRESET_THEMES_DATABASE) {
  if (!ids.has(t.suggestedVideo)) { console.log(`  FAIL tema "${t.id}" sugere GIF inexistente "${t.suggestedVideo}"`); bad++; }
}
// Cada arte de HUD precisa de um GIF pareado existente — o "Aplicar" da aba
// Arts & HUDs depende disso para montar o fundo na telinha.
for (const art of HUD_ART_CATALOG) {
  const gifId = ART_GIF_MAP[art.id];
  if (!gifId) { console.log(`  FAIL arte "${art.id}" sem GIF pareado`); bad++; }
  else if (!ids.has(gifId)) { console.log(`  FAIL arte "${art.id}" aponta pro GIF inexistente "${gifId}"`); bad++; }
}
// Cada widget da biblioteca precisa apontar para um sensor existente.
for (const w of prefs.WIDGET_LIBRARY) {
  if (w.field && !prefs.SENSOR_BY_ID[w.field]) {
    console.log(`  FAIL widget "${w.id}" usa sensor inexistente "${w.field}"`); bad++;
  }
}
failures += bad;
console.log(
  `  ${bad === 0 ? 'OK  ' : 'FAIL'} ${PRESET_VIDEOS_DATABASE.length} fundos `
  + `(${perFormat.gif} gif / ${perFormat.mp4} mp4 / ${perFormat.jpg} img), `
  + `${READY_HUD_GIF_THEMES.length} combos, ${prefs.PRESET_THEMES_DATABASE.length} temas, `
  + `${HUD_ART_CATALOG.length} artes, ${prefs.WIDGET_LIBRARY.length} widgets, `
  + `${prefs.SENSOR_FIELDS.length} sensores — ${bad} referências quebradas`
);

console.log('\n[6] Manifesto enviado à telinha');
const manifest = TurzxLink.buildManifest({
  media: DEFAULT_PREFERENCES.video,
  hudStyle: 'cyber',
  hudLayout: DEFAULT_PREFERENCES.hud.layout,
  hudModel: HUD_MODELS[0]
});
// Todo bloco ligado no layout precisa virar um campo de telemetria — contar
// aqui em vez de fixar um número evita quebrar ao ganhar/perder um widget.
const expectedFields = Object.values(DEFAULT_PREFERENCES.hud.layout).filter(Boolean).length;
const okManifest =
  manifest.device.resolution === '480x320' &&
  manifest.background.file === 'cyber-city.gif' &&
  manifest.telemetry.fields.length === expectedFields;
if (!okManifest) {
  failures++;
  console.log(
    '  FAIL manifesto inesperado:', JSON.stringify(manifest.device), manifest.background.file,
    `${manifest.telemetry.fields.length}/${expectedFields} campos`
  );
}
else console.log(`  OK   ${manifest.device.resolution}, fundo ${manifest.background.file}, ${manifest.telemetry.fields.length} campos de telemetria`);

await server.close();
console.log(`\n${failures === 0 ? '✔ Todos os checks passaram' : `✘ ${failures} falha(s)`}\n`);
process.exit(failures === 0 ? 0 : 1);
