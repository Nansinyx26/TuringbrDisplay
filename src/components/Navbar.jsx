import React, { useState, useRef } from 'react';
import {
  Film, Zap, Moon, Sun, Globe, Download, ChevronLeft, ChevronRight, Menu, X, UserCircle
} from 'lucide-react';
import { translations } from '../services/i18n';
import { construirListaDeAbas, classeDaAba } from './navItems';
import { SyncBadge } from './SyncBadge';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { usePwaInstall } from '../hooks/usePwaInstall';

// Barra de topo do modo visitante (sem sessão). Quem está logado navega pela
// <Sidebar>, que cabe as 11 abas sem espremer nada.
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
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navTabsRef = useRef(null);

  const sync = useSyncStatus();
  const { isInstalled, instalar } = usePwaInstall();
  const t = translations[lang] || translations.pt;

  const tabsList = construirListaDeAbas({ t, comunidadeDisponivel, logado: Boolean(usuario) });

  const handleScrollTabs = (direction) => {
    if (navTabsRef.current) {
      navTabsRef.current.scrollBy({ left: direction === 'left' ? -180 : 180, behavior: 'smooth' });
    }
  };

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
            return (
              <button
                key={tab.id}
                className={`nav-tab-btn ${classeDaAba(tab)} ${activeTab === tab.id ? 'active' : ''}`}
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
                    disabled={tab.disabled}
                    title={tab.disabled ? tab.motivo : tab.label}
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
        {/* Entrar na comunidade — some por completo no modo offline */}
        {comunidadeDisponivel && !usuario && (
          <button className="conta-btn entrar" onClick={onAbrirLogin} title="Entrar na comunidade">
            <UserCircle size={16} />
            <span>Entrar</span>
          </button>
        )}

        {/* Botão Instalar App no PC (PWA) */}
        {!isInstalled && (
          <button
            className="pwa-install-btn"
            onClick={instalar}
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
        <SyncBadge sync={sync} t={t} />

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
