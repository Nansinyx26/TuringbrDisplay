import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { StaticArtBackground } from './components/StaticArtBackground';
import { VideoSelector } from './components/VideoSelector';
import { UploadPanel } from './components/UploadPanel';
import { VideoControlsPanel } from './components/VideoControlsPanel';
import { ThemeSelector } from './components/ThemeSelector';
import { ThemePreview } from './components/ThemePreview';
import { TurzxDisplayMode } from './components/TurzxDisplayMode';
import { PainelClassico } from './components/PainelClassico';
import { TurzxGuidePanel } from './components/TurzxGuidePanel';
import { HudShowcasePage } from './components/HudShowcasePage';
import { AuthModal } from './components/AuthModal';
import { FeedPage } from './pages/FeedPage';
import { ThemeDetailPage } from './pages/ThemeDetailPage';
import { PublishPage } from './pages/PublishPage';
import { ProfilePage } from './pages/ProfilePage';
import { useAuth } from './context/AuthContext';
import { useHashRoute } from './hooks/useHashRoute';
import { useGoogleOneTap } from './hooks/useGoogleOneTap';

import { ThemeStorage } from './services/ThemeStorage';
import { DEFAULT_PREFERENCES, PRESET_VIDEOS_DATABASE, PRESET_THEMES_DATABASE } from './services/UserPreferences';
import { TurzxLink } from './services/TurzxLink';
import { themeManager } from './themes/themeManager';
import { videoManager } from './themes/videoManager';
import { translations } from './services/i18n';

import { Film, Sparkles, RotateCcw, Cpu, Layers, Monitor } from 'lucide-react';

export default function App() {
  // loadConfig reconcilia a config salva com os padrões atuais: uma config
  // gravada por versão anterior (sem `hud`) não pode derrubar a renderização.
  const [config, setConfig] = useState(() => ThemeStorage.loadConfig(DEFAULT_PREFERENCES));

  const [lang, setLang] = useState('pt');
  const [videos, setVideos] = useState(PRESET_VIDEOS_DATABASE);
  const [activeTab, setActiveTab] = useState('dashboard');

  // Comunidade: modal de login, tema aberto e roteamento por hash.
  const { comunidadeDisponivel, usuario, carregando: carregandoSessao, entrarComGoogle, sair } = useAuth();

  // One Tap: quem já entrou uma vez neste navegador é reconhecido e logado sem
  // abrir modal. Só dispara depois que a tentativa de restaurar a sessão
  // terminou — senão apareceria por um instante para quem já está logado.
  useGoogleOneTap({
    ativo: comunidadeDisponivel && !carregandoSessao && !usuario,
    aoEntrar: (credential) => entrarComGoogle(credential).catch(() => {})
  });
  const { rota, navegar, limpar: limparRota } = useHashRoute();
  const [loginAberto, setLoginAberto] = useState(false);
  const [temaAberto, setTemaAberto] = useState(null);

  const t = translations[lang] || translations.pt;

  // Link compartilhado (#/tema/slug) abre direto no detalhe; #/feed e
  // #/publicar levam para as abas correspondentes.
  useEffect(() => {
    if (!rota.nome) return;
    if (rota.nome === 'tema' && rota.parametro) {
      setTemaAberto(rota.parametro);
      setActiveTab('comunidade');
    } else if (['feed', 'comunidade'].includes(rota.nome)) {
      setTemaAberto(null);
      setActiveTab('comunidade');
    } else if (rota.nome === 'publicar') {
      setActiveTab('publicar');
    } else if (rota.nome === 'perfil') {
      setActiveTab('perfil');
    }
  }, [rota]);

  const abrirTema = (tema) => {
    setTemaAberto(tema.slug ?? tema.id);
    setActiveTab('comunidade');
    navegar('tema', tema.slug ?? tema.id);
  };

  const voltarAoFeed = () => {
    setTemaAberto(null);
    navegar('feed');
  };

  // Aplica um tema da comunidade sobre a config atual do painel.
  const aplicarTemaDaComunidade = (configImportada) => {
    themeManager.resetVariables();
    setConfig(ThemeStorage.mergeWithDefaults(configImportada, DEFAULT_PREFERENCES));
    setTemaAberto(null);
    limparRota();
    setActiveTab('turzxMode');
  };

  useEffect(() => {
    themeManager.setTheme(config.theme);
    themeManager.setCustomVariables(config.customColors);
    ThemeStorage.saveConfig(config);
  }, [config]);

  // Opacidade/blur/brilho do vídeo agora afetam a prévia da telinha (o painel
  // tem arte preta fixa), então as variáveis precisam ser aplicadas aqui.
  useEffect(() => {
    videoManager.applyVideoStyles(config.video);
  }, [config.video]);

  // Puxa a config do MongoDB Atlas (via API) uma vez, no boot. Enquanto essa
  // leitura não termina, o CloudSync segura as gravações — senão o estado
  // inicial local sobrescreveria a config boa que está na nuvem.
  useEffect(() => {
    let vivo = true;
    ThemeStorage.pullFromDatabase()
      .then((remota) => {
        if (!vivo || !remota) return;
        setConfig((prev) => {
          const mesclada = ThemeStorage.mergeWithDefaults(remota, DEFAULT_PREFERENCES);
          // Blob de vídeo local não existe na outra máquina: mantém o atual.
          return prev.video?.isCustom ? { ...mesclada, video: prev.video } : mesclada;
        });
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);

  // Blob URLs não sobrevivem ao reload: reidrata o vídeo enviado pelo usuário
  // a partir do IndexedDB. Roda só na montagem, por isso lê o estado inicial.
  useEffect(() => {
    let revoked = null;
    const restoreCustomVideo = async () => {
      const saved = config.video;
      if (!saved?.isCustom || !saved.id) return;
      const url = await ThemeStorage.getVideoBlobUrl(saved.id);
      if (!url) return;
      revoked = url;
      setConfig(prev => ({ ...prev, video: { ...prev.video, url, previewUrl: url } }));
    };
    restoreCustomVideo();
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleVideoSettingChange = (key, value) => {
    setConfig(prev => ({
      ...prev,
      video: {
        ...prev.video,
        [key]: value
      }
    }));
  };

  const handleApplyVideo = (videoItem) => {
    setConfig(prev => ({
      ...prev,
      video: {
        // preserva os ajustes de reprodução (opacidade, blur, velocidade...)
        ...prev.video,
        id: videoItem.id,
        sceneId: videoItem.sceneId || videoItem.id,
        title: videoItem.title,
        category: videoItem.category,
        url: videoItem.url,
        previewUrl: videoItem.previewUrl || videoItem.url,
        type: videoItem.type,
        format: videoItem.format || videoItem.type,
        isGif: videoItem.isGif || videoItem.type === 'gif' || false,
        isImage: videoItem.isImage || videoItem.type === 'image' || false,
        isCustom: videoItem.isCustom || false,
        isLocal: videoItem.isLocal || false,
        resolution: videoItem.resolution || null
      },
      history: [
        { theme: prev.theme, videoTitle: videoItem.title, timestamp: Date.now() },
        ...prev.history.slice(0, 9)
      ]
    }));
  };

  const handleChangeHudStyle = (styleId) => {
    // Trocar o estilo à mão descarta a arte da aba Arts & HUDs: sem isso o
    // nome/cores da arte ficariam mentindo sobre o que está na telinha.
    setConfig(prev => ({ ...prev, hud: { ...prev.hud, style: styleId, art: null } }));
  };

  // Aplica uma arte inteira (estilo + paleta) vinda da aba Arts & HUDs
  const handleApplyHudArt = (art) => {
    if (!art) return;
    setConfig(prev => ({
      ...prev,
      hud: { ...prev.hud, style: art.style, art },
      history: [
        { theme: `HUD ${art.name}`, videoTitle: prev.video.title, timestamp: Date.now() },
        ...prev.history.slice(0, 9)
      ]
    }));
  };

  const handleToggleHudWidget = (widgetId) => {
    setConfig(prev => ({
      ...prev,
      hud: {
        ...prev.hud,
        layout: { ...prev.hud.layout, [widgetId]: !prev.hud.layout[widgetId] }
      }
    }));
  };

  const handleToggleAutoSync = (enabled) => {
    setConfig(prev => ({ ...prev, hud: { ...prev.hud, autoSync: enabled } }));
  };

  // Como a telinha está montada no gabinete: 0/180 = deitada, 90/270 = de pé.
  // Muda a área de desenho do HUD, então vive junto do resto da config do HUD.
  const handleChangeRotation = (rotation) => {
    setConfig(prev => ({ ...prev, hud: { ...prev.hud, rotation: Number(rotation) || 0 } }));
  };

  // Painel Clássico: cada controle grava um pedaço de `classico`, sem tocar no
  // resto da config (o brilho não pode zerar as cores das barras, por exemplo).
  const handleAlterarClassico = (patch) => {
    setConfig(prev => ({ ...prev, classico: { ...prev.classico, ...patch } }));
  };

  const handleAddCustomVideo = (customVideoItem) => {
    setVideos(prev => [customVideoItem, ...prev]);
  };

  const handleToggleFavorite = (videoId) => {
    setConfig(prev => {
      const isFav = prev.favorites.includes(videoId);
      const updatedFavs = isFav
        ? prev.favorites.filter(id => id !== videoId)
        : [...prev.favorites, videoId];

      return {
        ...prev,
        favorites: updatedFavs
      };
    });
  };

  const handleSelectThemePreset = (presetObj) => {
    themeManager.applyThemePreset(presetObj);
    const matchedVideo = videos.find(v => v.id === presetObj.suggestedVideo) || config.video;

    setConfig(prev => ({
      ...prev,
      theme: presetObj.id,
      customColors: {
        primary: presetObj.primary,
        secondary: presetObj.secondary,
        background: presetObj.bg,
        surface: presetObj.surface,
        card: presetObj.card,
        text: presetObj.text,
        border: presetObj.border,
        radius: presetObj.radius || '18px'
      },
      video: matchedVideo ? { ...prev.video, ...matchedVideo } : prev.video,
      history: [
        { theme: presetObj.name, videoTitle: matchedVideo?.title || prev.video.title, timestamp: Date.now() },
        ...prev.history.slice(0, 9)
      ]
    }));
  };

  const handleToggleReducedMotion = () => {
    setConfig(prev => ({
      ...prev,
      accessibility: {
        ...prev.accessibility,
        reducedMotion: !prev.accessibility.reducedMotion
      }
    }));
  };

  const handleQuickThemeToggle = () => {
    const nextPreset = config.theme === 'light'
      ? PRESET_THEMES_DATABASE.find(t => t.id === 'dark')
      : PRESET_THEMES_DATABASE.find(t => t.id === 'light');
    if (nextPreset) {
      handleSelectThemePreset(nextPreset);
    }
  };

  const handleToggleLang = () => {
    setLang(prev => (prev === 'pt' ? 'en' : 'pt'));
  };

  const handleCustomColorChange = (key, hexValue) => {
    setConfig(prev => ({
      ...prev,
      customColors: {
        ...prev.customColors,
        [key]: hexValue
      }
    }));
  };

  const handleResetCustomColors = () => {
    themeManager.resetVariables();
    setConfig(prev => ({
      ...prev,
      customColors: { ...DEFAULT_PREFERENCES.customColors }
    }));
  };

  const handleResetVideoSettings = () => {
    setConfig(prev => ({
      ...prev,
      video: { ...DEFAULT_PREFERENCES.video }
    }));
  };

  const handleRestoreAllDefaults = () => {
    if (window.confirm('Deseja restaurar todas as configurações e banco de temas ao padrão original?')) {
      themeManager.resetVariables();
      setConfig(DEFAULT_PREFERENCES);
    }
  };

  const handleImportThemeConfig = (importedConfig) => {
    if (!importedConfig) return;
    themeManager.resetVariables();
    // Arquivo externo pode vir de outra versão: reconcilia com os padrões.
    setConfig(ThemeStorage.mergeWithDefaults(importedConfig, DEFAULT_PREFERENCES));
    alert('Tema importado com sucesso!');
  };

  // Sair estando em uma aba só de logado (perfil, publicar) deixaria a tela
  // vazia: volta para o painel antes de derrubar a sessão.
  const handleSair = async () => {
    if (['perfil', 'publicar'].includes(activeTab)) setActiveTab('dashboard');
    limparRota();
    await sair();
  };

  // Logado: navegação vira barra lateral esquerda. Deslogado: barra de topo.
  const usarSidebar = Boolean(usuario);

  const propsDeNavegacao = {
    activeTab,
    setActiveTab,
    accessibility: config.accessibility,
    onToggleReducedMotion: handleToggleReducedMotion,
    currentTheme: config.theme,
    onToggleTheme: handleQuickThemeToggle,
    lang,
    onToggleLang: handleToggleLang,
    comunidadeDisponivel
  };

  return (
    <div className={`app-layout ${usarSidebar ? 'com-sidebar' : ''}`}>
      {/* 1. Arte preta fixa do painel (z-index: -999).
             O GIF/vídeo escolhido é tema da TELINHA, não do site. */}
      <StaticArtBackground />

      {/* 2. Navegação (z-index: 100) — lateral quando há sessão, topo quando não */}
      {usarSidebar ? (
        <Sidebar {...propsDeNavegacao} usuario={usuario} onSair={handleSair} />
      ) : (
        <Navbar
          {...propsDeNavegacao}
          usuario={usuario}
          onAbrirLogin={() => setLoginAberto(true)}
        />
      )}

      {/* Entrar leva direto para o perfil: sem isso a tela não muda visivelmente
          e dá a impressão de que o login não funcionou. */}
      <AuthModal
        aberto={loginAberto}
        aoFechar={() => setLoginAberto(false)}
        aoEntrarComSucesso={() => setActiveTab('perfil')}
      />

      {/* 3. Main Dashboard Content Layer (z-index: 1) */}
      <main id="main-content" className="main-content-container">
        {activeTab === 'dashboard' && (
          <div className="dashboard-grid">
            {/* Hero Welcome Card */}
            <div className="glass-card hero-card">
              <div className="hero-content">
                <span className="badge-pill"><Sparkles size={14} /> Turzx 3.5" IPS Hardware Support</span>
                <h1>{t.heroTitle}</h1>
                <p>{t.heroDesc}</p>
                <div className="hero-actions">
                  <button className="btn btn-primary" onClick={() => setActiveTab('turzxMode')}>
                    <Monitor size={16} /> {t.openTurzxMode}
                  </button>
                  <button className="btn btn-secondary" onClick={() => setActiveTab('gallery')}>
                    <Film size={16} /> {t.viewGallery} ({videos.length})
                  </button>
                </div>
              </div>

              <div className="active-status-box">
                <div className="status-row">
                  <span>{t.activeVideo}</span>
                  <strong>{config.video.title}</strong>
                </div>
                <div className="status-row">
                  <span>{t.format}</span>
                  <span className="theme-badge">{config.video.type?.toUpperCase()}</span>
                </div>
                <div className="status-row">
                  <span>{t.activeTheme}</span>
                  <span className="theme-badge">{config.theme.toUpperCase()}</span>
                </div>
              </div>
            </div>

            {/* Performance Metrics Card */}
            <div className="glass-card metrics-card">
              <div className="card-header-sm">
                <Cpu size={18} className="icon-accent" />
                <h3>{t.gpuMetricsTitle}</h3>
              </div>
              <div className="metrics-list">
                <div className="metric-item">
                  <span className="metric-label">{t.navGallery}:</span>
                  <span className="metric-status text-primary">{videos.length} {t.localPack}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">{t.resOptimized}</span>
                  <span className="metric-status text-success">480×320 IPS nativo</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">{t.hudModel}</span>
                  <span className="metric-status text-primary">{config.hud.style.toUpperCase()}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">{t.autoPause}</span>
                  <span className="metric-status text-success">{t.visibilityApi}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">{t.autoSave}</span>
                  <span className="metric-status text-success">LocalStorage + IndexedDB</span>
                </div>
              </div>
            </div>

            {/* Theme Database Grid Card */}
            <div className="glass-card full-width-card">
              <ThemeSelector
                currentTheme={config.theme}
                onSelectThemePreset={handleSelectThemePreset}
              />
            </div>

            {/* Embedded Video Gallery Quick Section */}
            <div className="glass-card full-width-card">
              <div className="section-header">
                <Film size={18} className="icon-accent" />
                <h3>{t.quickGalleryTitle} ({videos.length})</h3>
                <button className="btn btn-sm btn-link" onClick={() => setActiveTab('gallery')}>
                  {t.seeAll} ({videos.length}) →
                </button>
              </div>

              <VideoSelector
                videos={videos}
                currentVideo={config.video}
                favorites={config.favorites}
                onApplyVideo={handleApplyVideo}
                onToggleFavorite={handleToggleFavorite}
                onAddCustomVideo={handleAddCustomVideo}
                reducedMotion={config.accessibility.reducedMotion}
              />
            </div>

            {/* Global Actions Bar */}
            <div className="glass-card full-width-card restore-bar">
              <div className="restore-info">
                <Layers size={18} />
                <span>{t.restorePrompt}</span>
              </div>
              <button className="btn btn-danger" onClick={handleRestoreAllDefaults}>
                <RotateCcw size={16} /> {t.restoreDefaults}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'turzxMode' && (
          <div className="glass-card tab-content-card">
            <TurzxDisplayMode
              currentVideo={config.video}
              hud={config.hud}
              onChangeHudStyle={handleChangeHudStyle}
              onToggleHudWidget={handleToggleHudWidget}
              onToggleAutoSync={handleToggleAutoSync}
              onChangeRotation={handleChangeRotation}
              onApplyVideo={handleApplyVideo}
              onNavigateToGuide={() => setActiveTab('guide')}
            />
          </div>
        )}

        {activeTab === 'classico' && (
          <div className="glass-card tab-content-card">
            <div className="section-title">
              <h2>{t.navClassico}</h2>
              <p>
                A janela do app original da telinha, em português: rotação, fundo de texto, tema,
                nomes das peças (userDefine), brilho, barras de status e o par Executar / Parar.
              </p>
            </div>
            <PainelClassico
              config={config}
              onAlterarClassico={handleAlterarClassico}
              onChangeRotation={handleChangeRotation}
              onApplyVideo={handleApplyVideo}
              onChangeHudStyle={handleChangeHudStyle}
              onNavegar={setActiveTab}
            />
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="glass-card tab-content-card">
            <div className="section-title">
              <h2>{t.navGallery} ({videos.length})</h2>
              <p>Choose an MP4, WebM or Animated GIF background optimized for the Turzx 3.5 IPS hardware display.</p>
            </div>
            <VideoSelector
              videos={videos}
              currentVideo={config.video}
              favorites={config.favorites}
              onApplyVideo={handleApplyVideo}
              onToggleFavorite={handleToggleFavorite}
              onAddCustomVideo={handleAddCustomVideo}
              reducedMotion={config.accessibility.reducedMotion}
            />
          </div>
        )}

        {activeTab === 'upload' && (
          <div className="glass-card tab-content-card">
            <div className="section-title">
              <h2>{t.navUpload}</h2>
              <p>Upload your custom videos (MP4/WebM) or animated GIFs with drag and drop support and local database saving.</p>
            </div>
            <UploadPanel
              onApplyVideo={handleApplyVideo}
              onAddCustomVideo={handleAddCustomVideo}
              config={config}
              onExigirLogin={() => setLoginAberto(true)}
            />
          </div>
        )}

        {activeTab === 'videoControls' && (
          <div className="glass-card tab-content-card">
            <div className="section-title">
              <h2>{t.navControls}</h2>
              <p>Control opacity, blur, brightness, saturation, speed and playback options.</p>
            </div>
            <VideoControlsPanel
              videoSettings={config.video}
              onChange={handleVideoSettingChange}
              onReset={handleResetVideoSettings}
            />
          </div>
        )}

        {activeTab === 'themeStudio' && (
          <div className="glass-card tab-content-card">
            <div className="section-title">
              <h2>{t.navStudio}</h2>
              <p>Create custom color schemes and export your theme configuration.</p>
            </div>
            <ThemePreview
              customColors={config.customColors}
              onChangeColor={handleCustomColorChange}
              onResetCustomColors={handleResetCustomColors}
              onImportTheme={handleImportThemeConfig}
              fullConfig={config}
            />
          </div>
        )}
        {activeTab === 'guide' && (
          <div className="glass-card tab-content-card">
            <TurzxGuidePanel
              manifest={TurzxLink.buildManifest({ media: config.video, hudStyle: config.hud.style, hudLayout: config.hud.layout, rotation: config.hud.rotation })}
              onExportPackage={() => {
                const slug = (config.video.title || 'tema').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                const manifest = TurzxLink.buildManifest({ media: config.video, hudStyle: config.hud.style, hudLayout: config.hud.layout, rotation: config.hud.rotation });
                ThemeStorage.downloadJSON(manifest, `turzx-${config.hud.style}-${slug}.json`);
              }}
            />
          </div>
        )}

        {activeTab === 'comunidade' && (
          <div className="glass-card tab-content-card">
            {temaAberto ? (
              <ThemeDetailPage
                temaId={temaAberto}
                aoVoltar={voltarAoFeed}
                aoAplicarNoPainel={aplicarTemaDaComunidade}
                aoExigirLogin={() => setLoginAberto(true)}
              />
            ) : (
              <>
                <div className="section-title">
                  <h2>Comunidade</h2>
                  <p>Temas publicados por quem também usa a Telinha Turzx 3.5" IPS.</p>
                </div>
                <FeedPage aoAbrirTema={abrirTema} aoExigirLogin={() => setLoginAberto(true)} />
              </>
            )}
          </div>
        )}

        {activeTab === 'publicar' && (
          <div className="glass-card tab-content-card">
            <PublishPage
              config={config}
              aoExigirLogin={() => setLoginAberto(true)}
              aoPublicar={(tema) => abrirTema(tema)}
            />
          </div>
        )}

        {activeTab === 'perfil' && (
          <div className="glass-card tab-content-card">
            <ProfilePage
              aoAbrirTema={abrirTema}
              aoExigirLogin={() => setLoginAberto(true)}
            />
          </div>
        )}

        {activeTab === 'hudShowcase' && (
          <div className="glass-card tab-content-card">
            <HudShowcasePage
              currentHudStyle={config.hud.style}
              currentArtId={config.hud.art?.id || null}
              onChangeHudStyle={handleChangeHudStyle}
              onApplyHudArt={handleApplyHudArt}
              onApplyVideo={handleApplyVideo}
              onNavigateToTurzxMode={() => setActiveTab('turzxMode')}
            />
          </div>
        )}
      </main>
    </div>
  );
}
