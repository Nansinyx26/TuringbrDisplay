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
const {
  DEFAULT_PREFERENCES, PRESET_VIDEOS_DATABASE, READY_HUD_GIF_THEMES, HUD_MODELS, SCREEN_ROTATIONS,
  screenSizeFor
} = prefs;

const App = (await load('/src/App.jsx')).default;
const { TurzxDisplayMode } = await load('/src/components/TurzxDisplayMode.jsx');
const { PainelClassico } = await load('/src/components/PainelClassico.jsx');
const { montarWidgetsClassicos } = await load('/src/services/temaClassico.js');
const { VideoSelector } = await load('/src/components/VideoSelector.jsx');
const { UploadPanel } = await load('/src/components/UploadPanel.jsx');
const { VideoControlsPanel } = await load('/src/components/VideoControlsPanel.jsx');
const { ThemePreview } = await load('/src/components/ThemePreview.jsx');
const { TEMAS_DO_SITE, normalizarTema } = await load('/src/themes/themeManager.js');
const { TurzxLink } = await load('/src/services/TurzxLink.js');
const { HudShowcasePage, HUD_ART_CATALOG, ART_GIF_MAP } = await load('/src/components/HudShowcasePage.jsx');
const { AuthProvider } = await load('/src/context/AuthContext.jsx');
const { Sidebar } = await load('/src/components/Sidebar.jsx');
const { Navbar } = await load('/src/components/Navbar.jsx');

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

check('Painel Clássico', () => renderToString(React.createElement(PainelClassico, {
  config: DEFAULT_PREFERENCES,
  onAlterarClassico: noop, onChangeRotation: noop, onApplyVideo: noop,
  onChangeHudStyle: noop, onNavegar: noop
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
check('Estúdio de tema', () => renderToString(React.createElement(ThemePreview, {
  currentTheme: 'black', onToggleTheme: noop,
  onImportTheme: noop, fullConfig: DEFAULT_PREFERENCES
})));
check('Arts & HUDs', () => renderToString(React.createElement(HudShowcasePage, {
  currentHudStyle: 'cyber', currentArtId: null,
  onChangeHudStyle: noop, onApplyHudArt: noop, onApplyVideo: noop, onNavigateToTurzxMode: noop
})));

console.log('\n[1b] Navegação: barra de topo (visitante) e lateral (logado)');
const propsDeNavegacao = {
  activeTab: 'dashboard', setActiveTab: noop,
  accessibility: DEFAULT_PREFERENCES.accessibility, onToggleReducedMotion: noop,
  currentTheme: 'dark', onToggleTheme: noop,
  lang: 'pt', onToggleLang: noop,
  comunidadeDisponivel: true
};

check('Navbar (sem sessão)', () => renderToString(React.createElement(Navbar, {
  ...propsDeNavegacao, usuario: null, onAbrirLogin: noop
})));

// Com sessão a navegação é a lateral. Sem avatar é o caso comum de quem entrou
// por e-mail: o cartão da conta cai no ícone e não pode quebrar.
const usuarioFake = { nome: 'Nan Oliver', handle: 'nan', email: 'nan@exemplo.com', avatarUrl: null };

check('Sidebar (logado)', () => renderToString(React.createElement(Sidebar, {
  ...propsDeNavegacao, usuario: usuarioFake, onSair: noop
})));

check('Sidebar com avatar', () => renderToString(React.createElement(Sidebar, {
  ...propsDeNavegacao, usuario: { ...usuarioFake, avatarUrl: 'https://exemplo.com/a.png' }, onSair: noop
})));

// Offline (sem VITE_API_URL) as abas de comunidade ficam desabilitadas, e a
// aba "Meu Perfil" continua existindo porque a sessão existe.
check('Sidebar offline', () => {
  const html = renderToString(React.createElement(Sidebar, {
    ...propsDeNavegacao, comunidadeDisponivel: false, usuario: usuarioFake, onSair: noop
  }));
  if (!html.includes('disabled')) throw new Error('abas de comunidade deveriam estar desabilitadas');
  if (!html.includes('Meu Perfil')) throw new Error('perfil sumiu da lateral');
  return html;
});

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

console.log('\n[3c] Telinha em cada orientação (de pé e deitada)');
for (const rot of SCREEN_ROTATIONS) {
  const html = check(`Telinha ${rot.name}`, () => renderToString(React.createElement(TurzxDisplayMode, {
    currentVideo: DEFAULT_PREFERENCES.video,
    hud: { ...DEFAULT_PREFERENCES.hud, rotation: rot.id },
    onChangeHudStyle: noop, onToggleHudWidget: noop, onToggleAutoSync: noop,
    onChangeRotation: noop, onApplyVideo: noop
  })));
  // A moldura precisa carregar a caixa de desenho da orientação: é o que faz o
  // canvas e o arraste trabalharem em 320x480 com a telinha de pé.
  if (html && !html.includes(`--screen-w:${rot.width}px`) && !html.includes(`--screen-w: ${rot.width}px`)) {
    failures++;
    console.log(`  FAIL moldura de ${rot.name} não veio com ${rot.width}px de área de desenho`);
  }
}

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
// O site tem dois temas e só dois. Se alguém reintroduzir uma paleta de
// interface aqui, este teste avisa antes de a tela voltar a ter 60 cores.
if (TEMAS_DO_SITE.join(',') !== 'black,light') {
  console.log(`  FAIL temas do site deveriam ser black,light — vieram "${TEMAS_DO_SITE.join(',')}"`); bad++;
}
if (!TEMAS_DO_SITE.includes(DEFAULT_PREFERENCES.theme)) {
  console.log(`  FAIL tema padrão "${DEFAULT_PREFERENCES.theme}" não é um tema do site`); bad++;
}
// Config de versão antiga não pode deixar o <html> com um tema sem CSS.
for (const antigo of ['neon', 'matrix', 'gamer', 'dracula', undefined]) {
  if (!TEMAS_DO_SITE.includes(normalizarTema(antigo))) {
    console.log(`  FAIL tema legado "${antigo}" não migrou para um tema válido`); bad++;
  }
}
if (normalizarTema('paper-white') !== 'light') {
  console.log('  FAIL tema legado claro deveria migrar para "light"'); bad++;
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
  + `${READY_HUD_GIF_THEMES.length} combos, ${TEMAS_DO_SITE.length} temas de site, `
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

console.log('\n[7] Orientação no manifesto (o agente lê daqui para girar os pixels)');
let badRot = 0;
for (const rot of SCREEN_ROTATIONS) {
  const m = TurzxLink.buildManifest({
    media: DEFAULT_PREFERENCES.video,
    hudStyle: 'cyber',
    hudLayout: DEFAULT_PREFERENCES.hud.layout,
    rotation: rot.id
  });
  const ok =
    m.device.rotation === rot.id &&
    m.device.width === rot.width &&
    m.device.height === rot.height &&
    m.device.resolution === `${rot.width}x${rot.height}` &&
    m.device.orientation === rot.posture &&
    // O painel físico nunca muda — só a área de desenho gira.
    m.device.panel.resolution === '480x320';
  if (!ok) {
    badRot++;
    console.log(`  FAIL ${rot.name}: ${JSON.stringify(m.device)}`);
  }
}
failures += badRot;
if (badRot === 0) {
  console.log(`  OK   ${SCREEN_ROTATIONS.length} orientações (0/90/180/270) descritas no manifesto`);
}

console.log('\n[8] Painel Clássico: os controles chegam no manifesto e viram widgets');
{
  const classico = {
    fundoDeTexto: true,
    brilho: 40,
    barraFrente: { estilo: 'corPersonalizada', cor: '#00e5ff' },
    barraFundo: { estilo: 'oculta', cor: '#000000' },
    nomes: { userDefine1: 'Ryzen 7 5700X', userDefine2: 'GeForce RTX 5070', userDefine3: 'XPG 32GB', userDefine4: '' },
    clima: 'Ensolarado · SO'
  };
  const m = TurzxLink.buildManifest({
    media: DEFAULT_PREFERENCES.video, hudStyle: 'cyber', hudLayout: {}, rotation: 90, classico
  });
  const widgets = montarWidgetsClassicos(classico, 90);
  const tela = screenSizeFor(90);

  // Nome digitado no userDefine tem de aparecer como texto de um widget, e
  // widget nenhum pode nascer fora da área de desenho — é o que o agente
  // desenha na telinha física.
  const nomeNaTela = widgets.some((w) => w.text === 'Ryzen 7 5700X');
  const dentroDaTela = widgets.every((w) => w.x >= 0 && w.y >= 0 && w.x < tela.width && w.y < tela.height);

  const ok =
    m.device.brightness === 40 &&
    m.hud.textBackground === true &&
    m.hud.statusBar.front.cor === '#00e5ff' &&
    m.hud.statusBar.back === null &&
    nomeNaTela && dentroDaTela;

  if (!ok) {
    failures++;
    console.log('  FAIL', JSON.stringify({ brightness: m.device.brightness, statusBar: m.hud.statusBar, nomeNaTela, dentroDaTela }));
  } else {
    console.log(`  OK   brilho 40%, barra de fundo oculta, ${widgets.length} widgets dentro de ${tela.width}×${tela.height}`);
  }
}

await server.close();
console.log(`\n${failures === 0 ? '✔ Todos os checks passaram' : `✘ ${failures} falha(s)`}\n`);
process.exit(failures === 0 ? 0 : 1);
