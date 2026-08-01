import React, { useState } from 'react';
import { Layers, Zap, Check, Star, Eye, Monitor } from 'lucide-react';
import { PRESET_GIFS_DATABASE } from '../services/UserPreferences';
import { HUD_ART_CATALOG, ART_GIF_MAP, HUD_ART_CATEGORIES } from '../services/hudArts';

// O catálogo (53 artes) mora em services/hudArts.js. Reexportado aqui porque
// o smoke test e outras telas consomem a partir desta página.
export { HUD_ART_CATALOG, ART_GIF_MAP } from '../services/hudArts';

const CATEGORIES = HUD_ART_CATEGORIES;

// ============================================================
// Mini HUD Preview — Preview em CSS puro de cada arte
// ============================================================
function MiniHudPreview({ art, isCyber, isNeon, isRetro }) {
  const { accent, secondary } = art;

  if (art.preview === 'terminal') {
    return (
      <div className="hud-art-screen" style={{ background: '#000', fontFamily: 'monospace' }}>
        <div className="matrix-rain-preview">
          {['01001 10101', '11010 00110', '10110 11001', '00111 10100', '11001 01011', '01010 11110'].map((row, i) => (
            <div key={i} style={{ color: accent, opacity: 0.9 - i * 0.12, fontSize: '8px', letterSpacing: '2px' }}>{row}</div>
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

  if (art.preview === 'tactical') {
    return (
      <div className="hud-art-screen" style={{ background: `radial-gradient(circle at 50% 50%, ${accent}14 0%, #060a08 70%)` }}>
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

  if (art.preview === 'arcade') {
    return (
      <div className="hud-art-screen" style={{ background: `linear-gradient(180deg, #0d0015 0%, ${secondary}22 60%, ${accent}18 100%)` }}>
        {/* grade de perspectiva tingida pela cor secundária da arte */}
        <div style={{ position: 'absolute', bottom: '20px', left: 0, right: 0, overflow: 'hidden', opacity: 0.4 }}>
          {[0, 5, 10, 15, 20].map(i => <div key={i} style={{ width: '100%', height: '1px', background: `linear-gradient(90deg,transparent,${secondary},transparent)`, marginBottom: `${i}px` }} />)}
        </div>
        <div className="art-hud-overlay">
          <div style={{ textAlign: 'center', fontFamily: 'monospace' }}>
            <div style={{ color: accent, fontSize: '18px', fontWeight: 900, textShadow: `0 0 10px ${accent}`, letterSpacing: '2px' }}>
              CPU 067%
            </div>
            <div style={{ color: secondary, fontSize: '8px', letterSpacing: '1px', marginTop: '2px' }}>
              ◄ GPU ►  082%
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

  if (art.preview === 'panel') {
    return (
      <div className="hud-art-screen" style={{ background: `linear-gradient(135deg, #05070c 0%, ${accent}1f 100%)` }}>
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
export const HudShowcasePage = ({
  currentHudStyle,
  currentArtId,
  onChangeHudStyle,
  onApplyHudArt,
  onApplyVideo,
  onNavigateToTurzxMode
}) => {
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [favorites, setFavorites] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);

  const handleApply = (art) => {
    // 1. Arte completa (estilo + cores) vai para o estado global do HUD, senão
    //    12 artes viravam só 4 estilos e a telinha não mudava de verdade.
    if (onApplyHudArt) {
      onApplyHudArt({
        id: art.id,
        name: art.name,
        style: art.style,
        accent: art.accent,
        secondary: art.secondary
      });
    } else {
      onChangeHudStyle(art.style);
    }

    // 2. Aplicar também o GIF de fundo correspondente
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
            isApplied={currentArtId ? currentArtId === art.id : currentHudStyle === art.style}
            isFavorite={favorites.includes(art.id)}
            onApply={handleApply}
            onToggleFavorite={toggleFavorite}
          />
        ))}
      </div>
    </div>
  );
};
