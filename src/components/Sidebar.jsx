import React, { useState, useEffect, useCallback } from 'react';
import {
  Film, Zap, Moon, Sun, Globe, Download, ChevronLeft, ChevronRight,
  Menu, X, UserCircle, LogOut
} from 'lucide-react';
import { translations } from '../services/i18n';
import { construirGruposDeAbas, classeDaAba } from './navItems';
import { SyncBadge } from './SyncBadge';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { usePwaInstall } from '../hooks/usePwaInstall';

const CHAVE_COLAPSO = 'auravision:sidebar-colapsada';

const lerColapso = () => {
  try {
    return localStorage.getItem(CHAVE_COLAPSO) === '1';
  } catch {
    return false;
  }
};

// Barra lateral esquerda do modo logado.
//
// Substitui a navbar horizontal: com 11 abas + ações a barra de cima ficava
// espremida e o usuário precisava rolar as abas para achar qualquer coisa.
// Na vertical tudo cabe agrupado por assunto, com espaço para a conta e o
// botão de sair.
export const Sidebar = ({
  activeTab,
  setActiveTab,
  accessibility,
  onToggleReducedMotion,
  currentTheme,
  onToggleTheme,
  lang,
  onToggleLang,
  comunidadeDisponivel = false,
  usuario,
  onSair,
  onAbrirLogin
}) => {
  const [colapsada, setColapsada] = useState(lerColapso);
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);

  const sync = useSyncStatus();
  const { isInstalled, instalar } = usePwaInstall();
  const t = translations[lang] || translations.pt;

  const grupos = construirGruposDeAbas({ t, comunidadeDisponivel, logado: Boolean(usuario) });

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_COLAPSO, colapsada ? '1' : '0');
    } catch {
      // localStorage bloqueado (modo privado): a preferência só não persiste.
    }
  }, [colapsada]);

  // A barra vira gaveta no celular; Esc é a saída esperada de qualquer gaveta.
  useEffect(() => {
    if (!menuMobileAberto) return undefined;
    const aoTeclar = (e) => {
      if (e.key === 'Escape') setMenuMobileAberto(false);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [menuMobileAberto]);

  const irPara = useCallback((tabId) => {
    setActiveTab(tabId);
    setMenuMobileAberto(false);
  }, [setActiveTab]);

  const nomeExibido = usuario?.nome || usuario?.handle || 'Minha conta';

  return (
    <>
      {/* Barra compacta de topo — só aparece no celular, onde a lateral vira gaveta */}
      <div className="sidebar-mobile-bar">
        <button
          className="sidebar-burger"
          onClick={() => setMenuMobileAberto(true)}
          aria-label="Abrir menu de navegação"
        >
          <Menu size={18} />
        </button>
        <div className="sidebar-mobile-brand">
          <div className="logo-icon-wrapper"><Film size={18} /></div>
          <h2>AuraVision</h2>
        </div>
        {comunidadeDisponivel && !usuario && (
          <button
            className="sidebar-mobile-login-btn"
            onClick={onAbrirLogin}
            title="Entrar na comunidade"
          >
            <UserCircle size={16} />
            <span>Entrar</span>
          </button>
        )}
        <button
          className="theme-quick-toggle"
          onClick={onToggleTheme}
          title="Alternar entre tema Claro e Escuro"
        >
          {currentTheme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>

      {menuMobileAberto && (
        <button
          className="sidebar-backdrop"
          onClick={() => setMenuMobileAberto(false)}
          aria-label="Fechar menu de navegação"
        />
      )}

      <aside
        className={`app-sidebar ${colapsada ? 'is-collapsed' : ''} ${menuMobileAberto ? 'is-open' : ''}`}
      >
        <div className="sidebar-header">
          <div className="logo-icon-wrapper"><Film size={20} /></div>
          <div className="sidebar-brand-text">
            <div className="brand-title-row">
              <h2>AuraVision</h2>
              <span className="dev-signature">by dev Nan Oliver</span>
            </div>
            <span className="brand-subtitle">{t.brandSubtitle}</span>
          </div>

          <button
            className="sidebar-collapse-btn"
            onClick={() => setColapsada((v) => !v)}
            title={colapsada ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            aria-label={colapsada ? 'Expandir barra lateral' : 'Recolher barra lateral'}
          >
            {colapsada ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>

          <button
            className="sidebar-close-mobile"
            onClick={() => setMenuMobileAberto(false)}
            aria-label="Fechar menu"
          >
            <X size={16} />
          </button>
        </div>

        {/* Cartão da conta: atalho para perfil (logado) ou botão para Entrar (visitante) */}
        {comunidadeDisponivel && !usuario ? (
          <button
            className="sidebar-user deslogado"
            onClick={onAbrirLogin}
            title="Entrar na comunidade"
          >
            <span className="sidebar-user-avatar vazio">
              <UserCircle size={20} />
            </span>
            <span className="sidebar-user-info">
              <strong>Entrar</strong>
              <span>Comunidade & Temas</span>
            </span>
          </button>
        ) : usuario ? (
          <button
            className={`sidebar-user ${activeTab === 'perfil' ? 'active' : ''}`}
            onClick={() => irPara('perfil')}
            title={`Entrou como @${usuario?.handle}`}
          >
            {usuario?.avatarUrl ? (
              <img src={usuario.avatarUrl} alt="" className="sidebar-user-avatar" />
            ) : (
              <span className="sidebar-user-avatar vazio">
                <UserCircle size={20} />
              </span>
            )}
            <span className="sidebar-user-info">
              <strong>{nomeExibido}</strong>
              <span>@{usuario?.handle}</span>
            </span>
          </button>
        ) : null}

        <nav className="sidebar-nav">
          {grupos.map((grupo) => (
            <div className="sidebar-group" key={grupo.id}>
              <span className="sidebar-group-label">{grupo.label}</span>
              {grupo.itens.map((aba) => {
                const Icone = aba.icon;
                return (
                  <button
                    key={aba.id}
                    className={`sidebar-link ${classeDaAba(aba)} ${activeTab === aba.id ? 'active' : ''}`}
                    onClick={() => irPara(aba.id)}
                    disabled={aba.disabled}
                    title={aba.disabled ? aba.motivo : aba.label}
                  >
                    <Icone size={17} className="sidebar-link-icon" />
                    <span className="sidebar-link-label">{aba.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <SyncBadge sync={sync} t={t} className="sidebar-sync" />

          <div className="sidebar-actions">
            <button
              className="sidebar-action-btn"
              onClick={onToggleTheme}
              title="Alternar entre tema Claro e Escuro"
            >
              {currentTheme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              <span>{currentTheme === 'light' ? 'Tema Escuro' : 'Tema Claro'}</span>
            </button>

            <button
              className="sidebar-action-btn"
              onClick={onToggleLang}
              title="Alternar idioma (Português / English)"
            >
              <Globe size={16} />
              <span>{lang === 'pt' ? 'PT-BR' : 'EN-US'}</span>
            </button>

            <button
              className={`sidebar-action-btn ${accessibility?.reducedMotion ? 'active' : ''}`}
              onClick={onToggleReducedMotion}
              title="Reduzir movimento: pausa vídeos e desativa animações para melhor acessibilidade e desempenho"
            >
              <Zap size={16} />
              <span>{accessibility?.reducedMotion ? t.reducedMotionOn : t.reduceMotion}</span>
            </button>

            {!isInstalled && (
              <button
                className="sidebar-action-btn instalar"
                onClick={instalar}
                title="Instalar AuraVision como App de Desktop no PC"
              >
                <Download size={16} />
                <span>Instalar no PC</span>
              </button>
            )}
          </div>

          {usuario && (
            <button className="sidebar-logout" onClick={onSair} title="Sair da conta">
              <LogOut size={16} />
              <span>Sair</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
