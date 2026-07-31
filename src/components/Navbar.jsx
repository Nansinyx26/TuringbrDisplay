import React, { useState, useEffect } from 'react';
import { Film, Sliders, Palette, Zap, CheckCircle2, Moon, Sun, Activity, Upload, Monitor, Globe, HelpCircle, Layers, Download } from 'lucide-react';
import { translations } from '../services/i18n';

export const Navbar = ({
  activeTab,
  setActiveTab,
  accessibility,
  onToggleReducedMotion,
  currentTheme,
  onToggleTheme,
  lang,
  onToggleLang
}) => {
  const [dbSyncTime, setDbSyncTime] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const t = translations[lang] || translations.pt;

  useEffect(() => {
    const handleDbSynced = (e) => {
      setDbSyncTime(e.detail.timestamp);
    };
    window.addEventListener('db-synced', handleDbSynced);
    return () => window.removeEventListener('db-synced', handleDbSynced);
  }, []);

  // Evento PWA para instalar o app no PC/Windows
  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) {
      alert('Para instalar no PC:\n\nNo Chrome ou Edge, clique no ícone de computador/instalação no canto direito da barra de endereço URL!');
      return;
    }
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setInstallPrompt(null);
    }
  };

  return (
    <header className="navbar-container">
      <div className="navbar-brand">
        <div className="logo-icon-wrapper">
          <Film size={22} />
        </div>
        <div className="brand-text">
          <div className="brand-title-row">
            <h2>AuraVision</h2>
            <span className="dev-signature">by dev Nan Oliver</span>
          </div>
          <span className="brand-subtitle">{t.brandSubtitle}</span>
        </div>
      </div>

      <nav className="nav-tabs">
        <button
          className={`nav-tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <Activity size={16} /> {t.navDashboard}
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'turzxMode' ? 'active' : ''}`}
          onClick={() => setActiveTab('turzxMode')}
        >
          <Monitor size={16} /> {t.navTurzxMode}
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'gallery' ? 'active' : ''}`}
          onClick={() => setActiveTab('gallery')}
        >
          <Film size={16} /> {t.navGallery}
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'upload' ? 'active' : ''}`}
          onClick={() => setActiveTab('upload')}
        >
          <Upload size={16} /> {t.navUpload}
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'videoControls' ? 'active' : ''}`}
          onClick={() => setActiveTab('videoControls')}
        >
          <Sliders size={16} /> {t.navControls}
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'themeStudio' ? 'active' : ''}`}
          onClick={() => setActiveTab('themeStudio')}
        >
          <Palette size={16} /> {t.navStudio}
        </button>

        <button
          className={`nav-tab-btn guide-tab ${activeTab === 'guide' ? 'active' : ''}`}
          onClick={() => setActiveTab('guide')}
        >
          <HelpCircle size={16} /> Guia de Conexão
        </button>

        <button
          className={`nav-tab-btn art-tab ${activeTab === 'hudShowcase' ? 'active' : ''}`}
          onClick={() => setActiveTab('hudShowcase')}
        >
          <Layers size={16} /> Arte &amp; HUDs
        </button>
      </nav>

      <div className="navbar-actions">
        {/* Botão Instalar App no PC (PWA) */}
        {!isInstalled && (
          <button
            className="pwa-install-btn"
            onClick={handleInstallClick}
            title="Instalar AuraVision como App de Desktop no PC"
          >
            <Download size={15} />
            <span>Instalar no PC</span>
          </button>
        )}

        {/* Language Switcher Toggle */}
        <button
          className="a11y-toggle-btn"
          onClick={onToggleLang}
          title="Alternar idioma (Português / English)"
        >
          <Globe size={15} />
          <span>{lang === 'pt' ? 'PT-BR' : 'EN-US'}</span>
        </button>

        {/* Sync Status Badge */}
        <div className="sync-status-badge" title="Auto-salvo no LocalStorage e Banco de Dados">
          <CheckCircle2 size={14} className="sync-icon" />
          <span>{dbSyncTime ? t.synced : t.saved}</span>
        </div>

        {/* Accessibility Reduced Motion Toggle */}
        <button
          className={`a11y-toggle-btn ${accessibility?.reducedMotion ? 'active' : ''}`}
          onClick={onToggleReducedMotion}
          title="Reduzir movimento: Pausa vídeos e desativa animações para melhor acessibilidade e desempenho"
        >
          <Zap size={16} />
          <span className="a11y-label">
            {accessibility?.reducedMotion ? t.reducedMotionOn : t.reduceMotion}
          </span>
        </button>

        {/* Quick Theme Toggle */}
        <button
          className="theme-quick-toggle"
          onClick={onToggleTheme}
          title="Alternar entre tema Claro e Escuro"
        >
          {currentTheme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </div>
    </header>
  );
};
