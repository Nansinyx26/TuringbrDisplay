import React from 'react';
import { Sparkles, Download, Upload, Share2, RefreshCw } from 'lucide-react';
import { ThemeStorage } from '../services/ThemeStorage';

export const ThemePreview = ({
  customColors,
  onChangeColor,
  onResetCustomColors,
  onImportTheme,
  fullConfig
}) => {

  const handleExport = () => {
    ThemeStorage.exportConfigAsJSON(fullConfig);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const config = await ThemeStorage.importConfigFromJSON(file);
        onImportTheme(config);
      } catch (err) {
        alert('Erro ao importar arquivo JSON: ' + err.message);
      }
    }
  };

  const handleShare = () => {
    const shareData = {
      title: 'Meu Tema Personalizado',
      text: `Confira meu tema personalizado no Video Dashboard!`,
      url: window.location.href
    };
    if (navigator.share) {
      navigator.share(shareData).catch(console.warn);
    } else {
      navigator.clipboard.writeText(JSON.stringify(fullConfig, null, 2));
      alert('Configuração do tema copiada para a área de transferência!');
    }
  };

  return (
    <div className="theme-studio-container">
      <div className="section-header">
        <Sparkles size={18} className="icon-accent" />
        <h3>Editor de Tema Personalizado</h3>
        <button className="reset-mini-btn" onClick={onResetCustomColors}>
          <RefreshCw size={14} /> Resetar Cores
        </button>
      </div>

      <div className="color-pickers-grid">
        <div className="color-field">
          <label>Cor Primária</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              value={customColors.primary || '#3b82f6'}
              onChange={(e) => onChangeColor('primary', e.target.value)}
            />
            <span>{customColors.primary}</span>
          </div>
        </div>

        <div className="color-field">
          <label>Cor Secundária</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              value={customColors.secondary || '#60a5fa'}
              onChange={(e) => onChangeColor('secondary', e.target.value)}
            />
            <span>{customColors.secondary}</span>
          </div>
        </div>

        <div className="color-field">
          <label>Fundo da Interface</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              value={customColors.background || '#0f172a'}
              onChange={(e) => onChangeColor('background', e.target.value)}
            />
            <span>{customColors.background}</span>
          </div>
        </div>

        <div className="color-field">
          <label>Superfície (Surface)</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              value={customColors.surface || '#111827'}
              onChange={(e) => onChangeColor('surface', e.target.value)}
            />
            <span>{customColors.surface}</span>
          </div>
        </div>

        <div className="color-field">
          <label>Cartões (Cards)</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              value={customColors.card || '#1e293b'}
              onChange={(e) => onChangeColor('card', e.target.value)}
            />
            <span>{customColors.card}</span>
          </div>
        </div>

        <div className="color-field">
          <label>Bordas</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              value={customColors.border || '#334155'}
              onChange={(e) => onChangeColor('border', e.target.value)}
            />
            <span>{customColors.border}</span>
          </div>
        </div>
      </div>

      {/* Radius Slider */}
      <div className="slider-item" style={{ marginTop: '16px' }}>
        <div className="slider-header">
          <span>Arredondamento das Bordas (Border Radius)</span>
          <span className="slider-value">{customColors.radius || '18px'}</span>
        </div>
        <input
          type="range"
          min="0"
          max="32"
          step="2"
          value={parseInt(customColors.radius || 18, 10)}
          onChange={(e) => onChangeColor('radius', `${e.target.value}px`)}
        />
      </div>

      {/* Extra Action Buttons */}
      <div className="theme-actions-row">
        <button className="btn btn-secondary" onClick={handleExport}>
          <Download size={16} /> Exportar Tema (JSON)
        </button>

        <label className="btn btn-secondary cursor-pointer">
          <Upload size={16} /> Importar Tema
          <input
            type="file"
            accept=".json"
            onChange={handleImportFile}
            style={{ display: 'none' }}
          />
        </label>

        <button className="btn btn-secondary" onClick={handleShare}>
          <Share2 size={16} /> Compartilhar
        </button>
      </div>
    </div>
  );
};
