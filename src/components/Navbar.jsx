import React, { useState, useEffect, useRef } from 'react';
import {
  Film, Sliders, Palette, Zap, CheckCircle2, Moon, Sun, Activity, Upload, Monitor, Globe,
  HelpCircle, Layers, Download, ChevronLeft, ChevronRight, Menu, X,
  Cloud, CloudOff, CloudCheck, AlertCircle, Users, Send, UserCircle, LayoutPanelLeft
} from 'lucide-react';
import { translations } from '../services/i18n';
import { CloudSync } from '../services/CloudSync';

export const Navbar = ({
  activeTab,
  setActiveTab,
  accessibility,
  onToggleReducedMotion,
  currentTheme,
  onToggleTheme,
  lang,
  onToggleLang,
  comunidadeDisponivel = false,
  usuario = null,
  onAbrirLogin
}) => {
  const [sync, setSync] = useState(() => CloudSync.estadoAtual());
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const navTabsRef = useRef(null);
  const t = translations[lang] || translations.pt;

  useEffect(() => {
    const handleDbSynced = (e) => setSync(e.detail);
    window.addEventListener('db-synced', handleDbSynced);
    return () => window.removeEventListener('db-synced', handleDbSynced);
  }, []);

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

  const handleScrollTabs = (direction) => {
    if (navTabsRef.current) {
      navTabsRef.current.scrollBy({ left: direction === 'left' ? -180 : 180, behavior: 'smooth' });
    }
  };

  // Sem API configurada, as abas de comunidade aparecem desabilitadas com o
  // motivo no title — o painel não pode quebrar por causa disso.
  const tabsList = [
    { id: 'dashboard', label: t.navDashboard, icon: Activity },
    { id: 'turzxMode', label: t.navTurzxMode, icon: Monitor },
    { id: 'classico', label: t.navClassico, icon: LayoutPanelLeft },
    { id: 'gallery', label: t.navGallery, icon: Film },
    { id: 'upload', label: t.navUpload, icon: Upload },
    { id: 'videoControls', label: t.navControls, icon: Sliders },
    { id: 'themeStudio', label: t.navStudio, icon: Palette },
    {
      id: 'comunidade',
      label: 'Comunidade',
      icon: Users,
      isCommunity: true,
      disabled: !comunidadeDisponivel,
      motivo: 'Configure VITE_API_URL para ver a comunidade.'
    },
    {
      id: 'publicar',
      label: 'Publicar',
      icon: Send,
      isCommunity: true,
      disabled: !comunidadeDisponivel,
      motivo: 'Configure VITE_API_URL para publicar temas.'
    },
    { id: 'guide', label: 'Guia de Conexão', icon: HelpCircle, isGuide: true },
    { id: 'hudShowcase', label: 'Arte & HUDs', icon: Layers, isArt: true }
  ];

  const handleSelectTabFromMenu = (tabId) => {
    setActiveTab(tabId);
    setIsMenuOpen(false);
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

      {/* NAVEGAÇÃO DE ABAS COM SETAS ESQUERDA/DIREITA & MENU EXPLORAR */}
      <div className="nav-tabs-wrapper">
        <button
          className="nav-scroll-btn left"
          onClick={() => handleScrollTabs('left')}
          title="Rolar abas para a esquerda"
        >
          <ChevronLeft size={16} />
        </button>

        <nav className="nav-tabs" ref={navTabsRef}>
          {tabsList.map((tab) => {
            const IconComponent = tab.icon;
            const isTabActive = activeTab === tab.id;
            let extraClass = '';
            if (tab.isGuide) extraClass = 'guide-tab';
            if (tab.isArt) extraClass = 'art-tab';
            if (tab.isCommunity) extraClass = 'community-tab';

            return (
              <button
                key={tab.id}
                className={`nav-tab-btn ${extraClass} ${isTabActive ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                disabled={tab.disabled}
                title={tab.disabled ? tab.motivo : tab.label}
              >
                <IconComponent size={16} /> {tab.label}
              </button>
            );
          })}
        </nav>

        <button
          className="nav-scroll-btn right"
          onClick={() => handleScrollTabs('right')}
          title="Rolar abas para a direita"
        >
          <ChevronRight size={16} />
        </button>

        {/* BOTÃO EXPLORAR TODAS AS ABAS */}
        <button
          className="nav-explorer-menu-btn"
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          title="Explorar todas as abas em menu suspenso"
        >
          <Menu size={16} />
          <span>Explorar Abas</span>
        </button>

        {/* MENU SUSPENSO EXPLORAR ABAS */}
        {isMenuOpen && (
          <div className="nav-explorer-dropdown">
            <div className="dropdown-header">
              <span>Explorar Todas as Abas</span>
              <button className="btn-close-dropdown" onClick={() => setIsMenuOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="dropdown-tab-grid">
              {tabsList.map((tab) => {
                const IconComp = tab.icon;
                return (
                  <button
                    key={tab.id}
                    className={`dropdown-tab-item ${activeTab === tab.id ? 'active' : ''}`}
                    onClick={() => handleSelectTabFromMenu(tab.id)}
                  >
                    <IconComp size={16} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="navbar-actions">
        {/* Conta da comunidade — some por completo no modo offline */}
        {comunidadeDisponivel && (
          usuario ? (
            <button
              className="conta-btn"
              onClick={() => setActiveTab('perfil')}
              title={`Entrou como @${usuario.handle}`}
            >
              {usuario.avatarUrl ? (
                <img src={usuario.avatarUrl} alt="" className="conta-avatar" />
              ) : (
                <UserCircle size={16} />
              )}
              <span>@{usuario.handle}</span>
            </button>
          ) : (
            <button className="conta-btn entrar" onClick={onAbrirLogin} title="Entrar na comunidade">
              <UserCircle size={16} />
              <span>Entrar</span>
            </button>
          )
        )}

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

        {/* Estado real da sincronização com o MongoDB (via API do .env) */}
        <div
          className={`sync-status-badge sync-${sync.status}`}
          title={`${sync.mensagem}${sync.timestamp ? ` · ${new Date(sync.timestamp).toLocaleTimeString('pt-BR')}` : ''}`}
        >
          {sync.status === 'ok' ? (
            <CloudCheck size={14} className="sync-icon" />
          ) : sync.status === 'offline' ? (
            <CloudOff size={14} className="sync-icon" />
          ) : sync.status === 'erro' ? (
            <AlertCircle size={14} className="sync-icon" />
          ) : sync.status === 'aguardando' ? (
            <Cloud size={14} className="sync-icon" />
          ) : (
            <CheckCircle2 size={14} className="sync-icon" />
          )}
          <span>
            {sync.status === 'ok' ? t.synced
              : sync.status === 'offline' ? 'Offline'
                : sync.status === 'erro' ? 'Erro'
                  : sync.status === 'aguardando' ? 'Nuvem…'
                    : t.saved}
          </span>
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
