import React, { useState, useRef } from 'react';
import { Heart, Play, Check, Image as ImageIcon, Send } from 'lucide-react';

export const ThemeCard = ({
  item,
  isActive,
  isFavorite,
  onApply,
  onToggleFavorite,
  reducedMotion
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const previewVideoRef = useRef(null);

  const isGif = item.isGif || item.type === 'gif' || item.url?.endsWith('.gif');

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (!isGif && previewVideoRef.current && !reducedMotion) {
      previewVideoRef.current.currentTime = 0;
      previewVideoRef.current.play().catch(console.warn);
    }
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (!isGif && previewVideoRef.current) {
      previewVideoRef.current.pause();
    }
  };

  return (
    <div
      className={`theme-card ${isActive ? 'active' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="card-media-wrapper">
        {isGif ? (
          <img
            src={item.previewUrl || item.url}
            alt={item.title}
            className="card-preview-video"
            loading="lazy"
            decoding="async"
            style={{ objectFit: 'cover' }}
          />
        ) : !reducedMotion && isHovered ? (
          <video
            ref={previewVideoRef}
            src={item.previewUrl || item.url}
            muted
            loop
            playsInline
            className="card-preview-video"
          />
        ) : (
          <div className="card-thumbnail-placeholder" style={{ background: getCategoryGradient(item.category) }}>
            {isGif ? <ImageIcon className="card-play-icon" size={28} /> : <Play className="card-play-icon" size={28} />}
          </div>
        )}

        <div className="card-badge">{item.category}</div>
        {item.resolution && <div className="card-badge-right">{item.resolution}</div>}

        <button
          className={`favorite-btn ${isFavorite ? 'is-fav' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(item.id);
          }}
          title={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
        >
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="card-details">
        <h4 className="card-title">{item.title}</h4>
        <div className="card-actions-group">
          <button
            className={`apply-btn ${isActive ? 'applied' : ''}`}
            onClick={() => onApply(item)}
            title="Aplicar na tela local e telinha Turzx"
          >
            {isActive ? (
              <>
                <Check size={14} /> Ativo
              </>
            ) : (
              <>
                <Send size={13} /> Subir
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

const CATEGORY_GRADIENTS = {
  'Cyberpunk': 'linear-gradient(135deg, #881337 0%, #be123c 100%)',
  'Tecnologia': 'linear-gradient(135deg, #0c4a6e 0%, #0891b2 100%)',
  'Espaço': 'linear-gradient(135deg, #1e1b4b 0%, #311b92 100%)',
  'Natureza': 'linear-gradient(135deg, #064e3b 0%, #047857 100%)',
  'Abstrato': 'linear-gradient(135deg, #4c1d95 0%, #6d28d9 100%)',
  'Retro': 'linear-gradient(135deg, #701a75 0%, #db2777 100%)',
  'Relaxamento': 'linear-gradient(135deg, #164e63 0%, #0e7490 100%)',
  'Online (Giphy)': 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)'
};

function getCategoryGradient(cat) {
  return CATEGORY_GRADIENTS[cat] || 'linear-gradient(135deg, #1e293b 0%, #334155 100%)';
}
