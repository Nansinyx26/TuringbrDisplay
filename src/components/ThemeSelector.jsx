import React, { useState } from 'react';
import { PRESET_THEMES_DATABASE, THEME_CATEGORIES } from '../services/UserPreferences';
import { Palette, Check, Sparkles, Wand2 } from 'lucide-react';

export const ThemeSelector = ({ currentTheme, onSelectThemePreset }) => {
  const [selectedCat, setSelectedCat] = useState('Todos');

  const filteredThemes = PRESET_THEMES_DATABASE.filter(t => {
    if (selectedCat === 'Todos') return true;
    return t.category === selectedCat;
  });

  return (
    <div className="theme-selector-container">
      <div className="section-header">
        <div className="flex-title">
          <Palette size={18} className="icon-accent" />
          <h3>Banco de Temas Prontos ({PRESET_THEMES_DATABASE.length} Temas)</h3>
        </div>
        <span className="badge-pill mini"><Sparkles size={12} /> Prontos para Uso</span>
      </div>

      {/* Category Pills */}
      <div className="category-tabs" style={{ marginBottom: '12px' }}>
        {THEME_CATEGORIES.map(cat => (
          <button
            key={cat}
            className={`category-tab ${selectedCat === cat ? 'active' : ''}`}
            onClick={() => setSelectedCat(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Theme Cards Grid */}
      <div className="theme-presets-grid">
        {filteredThemes.map((t) => {
          const isActive = currentTheme === t.id;
          return (
            <div
              key={t.id}
              className={`theme-preset-card ${isActive ? 'active' : ''}`}
              style={{
                '--preset-bg': t.bg,
                '--preset-surface': t.surface,
                '--preset-primary': t.primary,
                '--preset-border': t.border,
                // sem isto o texto herda a cor do tema ativo do painel e some
                // em cima da própria cor de fundo do preset (ex.: tema claro)
                '--preset-text': t.text
              }}
              onClick={() => onSelectThemePreset(t)}
            >
              <div className="preset-card-header">
                <div className="preset-dots">
                  <span className="dot" style={{ background: t.primary }}></span>
                  <span className="dot" style={{ background: t.secondary }}></span>
                </div>
                <span className="preset-cat-tag">{t.category}</span>
              </div>

              <div className="preset-card-body">
                <h4 className="preset-name">{t.name}</h4>
                <div className="color-swatch-row">
                  <div className="swatch" style={{ background: t.bg }} title="Fundo"></div>
                  <div className="swatch" style={{ background: t.card }} title="Cartão"></div>
                  <div className="swatch" style={{ background: t.primary }} title="Primária"></div>
                  <div className="swatch" style={{ background: t.secondary }} title="Secundária"></div>
                </div>
              </div>

              <div className="preset-card-footer">
                {isActive ? (
                  <span className="applied-label"><Check size={14} /> Tema Ativo</span>
                ) : (
                  <button className="btn-apply-preset">
                    <Wand2 size={13} /> Aplicar Tema
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
