import React, { useState } from 'react';
import { Layers, Zap, Check, Star, Eye, Monitor } from 'lucide-react';

// ============================================================
// CATÁLOGO DE ARTES DE HUD — Modelos com prévia CSS pura
// ============================================================
const HUD_ART_CATALOG = [
  {
    id: 'cyber-rog',
    name: 'Cyber ROG',
    category: 'Gaming',
    accent: '#00ff8c',
    secondary: '#ff0055',
    description: 'Anéis de telemetria estilo ASUS ROG com verde neon e cantos chanfrados.',
    style: 'cyber',
    tags: ['gaming', 'rog', 'neon', 'verde']
  },
  {
    id: 'neon-pulse-violet',
    name: 'Neon Pulse Violeta',
    category: 'Synthwave',
    accent: '#a855f7',
    secondary: '#ec4899',
    description: 'Aros roxo e rosa com bloom forte, ideal para fundos synthwave.',
    style: 'neon',
    tags: ['synthwave', 'roxo', 'rosa', 'bloom']
  },
  {
    id: 'clean-minimal',
    name: 'Clean Minimal',
    category: 'Minimal',
    accent: '#38bdf8',
    secondary: '#7dd3fc',
    description: 'Traço fino sem brilho, máxima legibilidade sobre qualquer fundo.',
    style: 'minimal',
    tags: ['minimal', 'clean', 'azul', 'simples']
  },
  {
    id: 'retro-arcade',
    name: 'Retro Arcade 80s',
    category: 'Retro',
    accent: '#ff71ce',
    secondary: '#01cdfe',
    description: 'Tipografia fliperama com paleta rosa/ciano dos anos 80.',
    style: 'retro',
    tags: ['retro', '80s', 'arcade', 'rosa']
  },
  {
    id: 'matrix-terminal',
    name: 'Matrix Terminal',
    category: 'Gaming',
    accent: '#00ff41',
    secondary: '#008f11',
    description: 'Verde mainframe puro, estilo terminal de hacker com dados em cascata.',
    style: 'cyber',
    tags: ['matrix', 'hacker', 'verde', 'terminal']
  },
  {
    id: 'space-nebula',
    name: 'Space Nebula HUD',
    category: 'Sci-Fi',
    accent: '#818cf8',
    secondary: '#60a5fa',
    description: 'Violeta estelar e azul profundo sobre fundo de nebulosa espacial.',
    style: 'neon',
    tags: ['espaço', 'sci-fi', 'nebulosa', 'violeta']
  },
  {
    id: 'military-tactical',
    name: 'Military Tactical',
    category: 'Tactical',
    accent: '#84cc16',
    secondary: '#a3e635',
    description: 'Estilo visão noturna militar com verde oliva e crosshair de mira.',
    style: 'minimal',
    tags: ['militar', 'tactical', 'verde', 'night-vision']
  },
  {
    id: 'hologram-teal',
    name: 'Hologram Teal',
    category: 'Sci-Fi',
    accent: '#2dd4bf',
    secondary: '#0d9488',
    description: 'Projeção holográfica em azul-turquesa com linhas de varredura.',
    style: 'cyber',
    tags: ['holograma', 'turquesa', 'sci-fi', 'projeção']
  },
  {
    id: 'vaporwave-sunset',
    name: 'Vaporwave Sunset',
    category: 'Aesthetic',
    accent: '#f472b6',
    secondary: '#fb923c',
    description: 'Rosa pastel e laranja pôr do sol, linhas de grade synthwave anos 90.',
    style: 'retro',
    tags: ['vaporwave', 'aesthetic', 'rosa', 'laranja']
  },
  {
    id: 'gold-premium',
    name: 'Gold Premium',
    category: 'Premium',
    accent: '#fbbf24',
    secondary: '#f59e0b',
    description: 'Dourado luxuoso com gradiente âmbar, visual de painel premium.',
    style: 'minimal',
    tags: ['premium', 'dourado', 'luxo', 'âmbar']
  },
  {
    id: 'ice-cold',
    name: 'Ice Cold System',
    category: 'Minimal',
    accent: '#bae6fd',
    secondary: '#38bdf8',
    description: 'Azul gelo cristalino com bordas finas e sombras suaves de frosted glass.',
    style: 'minimal',
    tags: ['gelo', 'azul', 'frio', 'cristal']
  },
  {
    id: 'blood-red',
    name: 'Blood Red Gaming',
    category: 'Gaming',
    accent: '#ef4444',
    secondary: '#dc2626',
    description: 'Vermelho intenso e preto para setup gaming agressivo.',
    style: 'cyber',
    tags: ['vermelho', 'gaming', 'agressivo', 'escuro']
  }
];

const CATEGORIES = ['Todos', 'Gaming', 'Synthwave', 'Minimal', 'Retro', 'Sci-Fi', 'Tactical', 'Aesthetic', 'Premium'];

// ============================================================
// Mini HUD Preview — Preview em CSS puro de cada arte
// ============================================================
function MiniHudPreview({ art, isCyber, isNeon, isRetro }) {
  const { accent, secondary } = art;

  if (art.id === 'matrix-terminal') {
    return (
      <div className="hud-art-screen" style={{ background: '#000', fontFamily: 'monospace' }}>
        <div className="matrix-rain-preview">
          {['01001 10101', '11010 00110', '10110 11001', '00111 10100', '11001 01011', '01010 11110'].map((row, i) => (
            <div key={i} style={{ color: `rgba(0,255,65,${0.9 - i * 0.12})`, fontSize: '8px', letterSpacing: '2px' }}>{row}</div>
          ))}
        </div>
        <div className="art-hud-overlay">
          <div className="art-top-row">
            <span style={{ color: accent, fontWeight: 700, fontSize: '9px' }}>SYS::ONLINE</span>
            <span style={{ color: secondary, fontSize: '9px' }}>00:14:22</span>
          </div>
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginTop: '4px' }}>
            {[['CPU', '67%'], ['GPU', '82%'], ['RAM', '54%']].map(([k, v]) => (
              <div key={k} style={{ textAlign: 'center' }}>
                <div style={{ color: accent, fontSize: '14px', fontWeight: 900 }}>{v}</div>
                <div style={{ color: secondary, fontSize: '7px' }}>{k}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: '4px', fontSize: '7px', color: accent }}>FPS: 144 &nbsp;&nbsp; PING: 12ms</div>
        </div>
      </div>
    );
  }

  if (art.id === 'military-tactical') {
    return (
      <div className="hud-art-screen" style={{ background: '#0a1a0a' }}>
        {/* Crosshair */}
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', opacity: 0.5 }}>
          <div style={{ width: '30px', height: '1px', background: accent, position: 'absolute', top: '0', left: '-15px' }} />
          <div style={{ width: '1px', height: '30px', background: accent, position: 'absolute', top: '-15px', left: '0' }} />
          <div style={{ width: '10px', height: '10px', border: `1px solid ${accent}`, position: 'absolute', top: '-5px', left: '-5px' }} />
        </div>
        <div className="art-hud-overlay">
          <div className="art-top-row">
            <span style={{ color: accent, fontSize: '7px', letterSpacing: '1px' }}>TGT::ACQUIRED</span>
            <span style={{ color: secondary, fontSize: '7px' }}>NVG ON</span>
          </div>
          {[['CPU CORE', 67], ['GPU VRAM', 82], ['SYS RAM', 54]].map(([label, val]) => (
            <div key={label} style={{ margin: '2px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '7px', color: accent, marginBottom: '1px' }}>
                <span>{label}</span><span>{val}%</span>
              </div>
              <div style={{ height: '3px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px' }}>
                <div style={{ width: `${val}%`, height: '100%', background: accent, borderRadius: '2px' }} />
              </div>
            </div>
          ))}
          <div style={{ fontSize: '7px', color: accent, marginTop: '2px', letterSpacing: '1px' }}>FPS::144 ◆ TEMP::48°C</div>
        </div>
      </div>
    );
  }

  if (art.id === 'retro-arcade' || art.id === 'vaporwave-sunset') {
    return (
      <div className="hud-art-screen" style={{ background: art.id === 'vaporwave-sunset' ? 'linear-gradient(180deg,#1a0030 0%,#2d0060 50%,#4a0080 100%)' : '#0d0015' }}>
        {art.id === 'vaporwave-sunset' && (
          <div style={{ position: 'absolute', bottom: '20px', left: 0, right: 0, overflow: 'hidden', opacity: 0.4 }}>
            {[0, 5, 10, 15, 20].map(i => <div key={i} style={{ width: '100%', height: '1px', background: `linear-gradient(90deg,transparent,${secondary},transparent)`, marginBottom: `${i}px` }} />)}
          </div>
        )}
        <div className="art-hud-overlay">
          <div style={{ textAlign: 'center', fontFamily: art.id === 'retro-arcade' ? 'monospace' : 'inherit' }}>
            <div style={{ color: accent, fontSize: '18px', fontWeight: 900, textShadow: `0 0 10px ${accent}`, letterSpacing: art.id === 'retro-arcade' ? '2px' : '1px' }}>
              {art.id === 'retro-arcade' ? 'CPU 067%' : '14:22'}
            </div>
            <div style={{ color: secondary, fontSize: '8px', letterSpacing: '1px', marginTop: '2px' }}>
              {art.id === 'retro-arcade' ? '◄ GPU ►  082%' : `${accent.toUpperCase()} SYSTEM`}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', justifyContent: 'center' }}>
            {[['♦ RAM', '54%'], ['♦ FAN', '1.4K'], ['♦ FPS', '144']].map(([k, v]) => (
              <div key={k} style={{ textAlign: 'center' }}>
                <div style={{ color: secondary, fontSize: '12px', fontWeight: 800 }}>{v}</div>
                <div style={{ color: accent, fontSize: '6px' }}>{k}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (art.id === 'gold-premium' || art.id === 'ice-cold') {
    return (
      <div className="hud-art-screen" style={{ background: art.id === 'gold-premium' ? 'linear-gradient(135deg,#1a1000,#2a1a00)' : 'linear-gradient(135deg,#001520,#002030)' }}>
        <div className="art-hud-overlay">
          <div style={{ textAlign: 'center', marginBottom: '6px' }}>
            <div style={{ color: accent, fontSize: '20px', fontWeight: 900 }}>14:22:05</div>
            <div style={{ color: secondary, fontSize: '7px', opacity: 0.7 }}>31 · JUL · 2026</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
            {[['CPU', '67%', '48°C'], ['GPU', '82%', '62°C'], ['RAM', '54%', '10.8GB'], ['FPS', '144', '60Hz']].map(([k, v, s]) => (
              <div key={k} style={{ background: `rgba(255,255,255,0.04)`, borderRadius: '6px', padding: '4px 6px', border: `1px solid ${accent}22` }}>
                <div style={{ color: accent, fontSize: '11px', fontWeight: 800 }}>{v}</div>
                <div style={{ color: secondary, fontSize: '6px', opacity: 0.8 }}>{k} · {s}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Generic gauge-style preview for cyber/neon/minimal
  return (
    <div className="hud-art-screen" style={{ background: 'radial-gradient(ellipse at center, rgba(15,20,35,0.95) 0%, rgba(5,8,15,1) 100%)' }}>
      <div className="art-hud-overlay">
        {/* Top bar */}
        <div className="art-top-row">
          <span style={{ color: accent, fontSize: '8px', fontWeight: 700 }}>14:22:05</span>
          <span style={{ color: secondary, fontSize: '7px' }}>DL 84MB/s</span>
        </div>

        {/* Gauge rings */}
        <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', margin: '4px 0' }}>
          {[['CPU', 67, accent], ['GPU', 82, secondary]].map(([label, pct, color]) => (
            <div key={label} style={{ textAlign: 'center' }}>
              <svg width="36" height="36" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
                <circle cx="18" cy="18" r="14" fill="none" stroke={color} strokeWidth="3"
                  strokeDasharray={`${(pct / 100) * 88} 88`}
                  strokeLinecap="round"
                  transform="rotate(-90 18 18)"
                  style={{ filter: `drop-shadow(0 0 3px ${color})` }}
                />
                <text x="18" y="22" textAnchor="middle" fill={color} fontSize="7" fontWeight="bold">{pct}</text>
              </svg>
              <div style={{ color, fontSize: '7px', marginTop: '-2px' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Bars */}
        {[['RAM', 54], ['FPS', 60]].map(([label, pct]) => (
          <div key={label} style={{ marginBottom: '3px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '6px', color: secondary, marginBottom: '1px' }}>
              <span>{label}</span><span>{label === 'FPS' ? '144' : `${pct}%`}</span>
            </div>
            <div style={{ height: '3px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: `linear-gradient(90deg,${accent},${secondary})`, borderRadius: '2px', boxShadow: `0 0 4px ${accent}` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// ART CARD
// ============================================================
function HudArtCard({ art, isApplied, onApply, isFavorite, onToggleFavorite }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={`hud-art-card ${isApplied ? 'applied' : ''}`}
      style={{ '--art-accent': art.accent, '--art-secondary': art.secondary }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Preview Screen */}
      <div className="hud-art-preview-wrapper">
        <MiniHudPreview art={art} />

        {/* Hover overlay */}
        {hovered && (
          <div className="hud-art-hover-overlay">
            <button className="btn btn-primary btn-sm" onClick={() => onApply(art)}>
              <Zap size={13} /> Aplicar HUD
            </button>
          </div>
        )}

        {/* Active badge */}
        {isApplied && (
          <div className="hud-art-active-badge">
            <Check size={12} /> Ativo
          </div>
        )}

        {/* Category pill */}
        <div className="hud-art-category-pill">{art.category}</div>
      </div>

      {/* Card Footer */}
      <div className="hud-art-card-body">
        <div className="hud-art-card-title-row">
          <h4 className="hud-art-name">{art.name}</h4>
          <button
            className={`hud-fav-btn ${isFavorite ? 'active' : ''}`}
            onClick={() => onToggleFavorite(art.id)}
            title="Favoritar"
          >
            <Star size={13} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>
        <p className="hud-art-desc">{art.description}</p>

        {/* Color swatches */}
        <div className="hud-art-swatches">
          <span className="swatch" style={{ background: art.accent }} title={art.accent} />
          <span className="swatch" style={{ background: art.secondary }} title={art.secondary} />
          <div className="hud-art-tags">
            {art.tags.slice(0, 3).map(tag => (
              <span key={tag} className="art-tag">#{tag}</span>
            ))}
          </div>
        </div>

        <button
          className={`btn btn-sm w-full ${isApplied ? 'btn-success' : 'btn-primary'}`}
          onClick={() => onApply(art)}
        >
          {isApplied ? <><Check size={13} /> HUD Aplicado</> : <><Eye size={13} /> Aplicar ao HUD</>}
        </button>
      </div>
    </div>
  );
}

// ============================================================
// PAGE PRINCIPAL
// ============================================================
// Map each HUD Art design to a paired background GIF
const ART_GIF_MAP = {
  'cyber-rog': 'cyber-city',
  'neon-pulse-violet': 'neon-tunnel',
  'clean-minimal': 'circuit-pulse',
  'retro-arcade': 'synthwave-grid',
  'matrix-terminal': 'matrix-rain',
  'space-nebula': 'deep-space',
  'military-tactical': 'hologram-globe',
  'hologram-teal': 'reactor-core',
  'vaporwave-sunset': 'vhs-glitch',
  'gold-premium': 'aurora-borealis',
  'ice-cold': 'lofi-rain',
  'blood-red': 'cyber-city'
};

export const HudShowcasePage = ({ currentHudStyle, onChangeHudStyle, onApplyVideo, onNavigateToTurzxMode }) => {
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [favorites, setFavorites] = useState([]);
  const [appliedId, setAppliedId] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const handleApply = (art) => {
    // 1. Atualizar estilo do HUD
    onChangeHudStyle(art.style);
    setAppliedId(art.id);

    // 2. Aplicar também o GIF de fundo correspondente se a função for passada
    const suggestedGifId = ART_GIF_MAP[art.id] || 'cyber-city';
    const media = PRESET_GIFS_DATABASE.find(g => g.id === suggestedGifId);
    if (media && onApplyVideo) {
      onApplyVideo(media);
    }

    setToastMsg(`Arte & HUD "${art.name}" aplicados com sucesso à telinha!`);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const toggleFavorite = (id) => {
    setFavorites(prev => prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]);
  };

  const filtered = HUD_ART_CATALOG.filter(art => {
    if (selectedCategory === 'Todos') return true;
    return art.category === selectedCategory;
  });

  return (
    <div className="hud-showcase-container">
      {toastMsg && (
        <div className="upload-toast success flex-title-between">
          <div className="flex-title">
            <Check size={16} />
            <span>{toastMsg}</span>
          </div>
          {onNavigateToTurzxMode && (
            <button className="btn btn-sm btn-primary" onClick={onNavigateToTurzxMode}>
              <Monitor size={13} /> Ver no Modo Telinha 3.5" →
            </button>
          )}
        </div>
      )}

      {/* Header */}
      <div className="showcase-header">
        <div className="flex-title">
          <Layers size={22} className="icon-accent" />
          <div>
            <h2>Arte & Modelos de HUD</h2>
            <p>Escolha entre {HUD_ART_CATALOG.length} designs prontos. Clique em <strong>Aplicar</strong> para ver imediatamente na Telinha 3.5" IPS.</p>
          </div>
        </div>
        <div className="showcase-stats">
          <span className="badge-pill mini"><Monitor size={13} /> {HUD_ART_CATALOG.length} modelos</span>
          <span className="badge-pill mini"><Star size={13} /> {favorites.length} favoritos</span>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="category-tabs">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            className={`category-tab ${selectedCategory === cat ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className="hud-art-grid">
        {filtered.map(art => (
          <HudArtCard
            key={art.id}
            art={art}
            isApplied={appliedId === art.id || (currentHudStyle === art.style && appliedId === null)}
            isFavorite={favorites.includes(art.id)}
            onApply={handleApply}
            onToggleFavorite={toggleFavorite}
          />
        ))}
      </div>
    </div>
  );
};
