import React from 'react';
import { Sliders, Eye, Sun, Droplet, FastForward, Play, Pause, VolumeX, Volume2, Repeat, Maximize2, Minimize2, RotateCcw } from 'lucide-react';

export const VideoControlsPanel = ({ videoSettings, onChange, onReset }) => {
  return (
    <div className="controls-panel">
      <div className="section-header">
        <Sliders size={18} className="icon-accent" />
        <h3>Controles do Vídeo</h3>
        <button className="reset-mini-btn" onClick={onReset} title="Restaurar padrão">
          <RotateCcw size={14} /> Restaurar
        </button>
      </div>

      <div className="controls-grid">
        {/* Play / Pause */}
        <div className="control-card">
          <label>Reprodução</label>
          <button
            className={`btn-toggle ${!videoSettings.paused ? 'active' : ''}`}
            onClick={() => onChange('paused', !videoSettings.paused)}
          >
            {videoSettings.paused ? (
              <>
                <Play size={16} /> Em Pausa
              </>
            ) : (
              <>
                <Pause size={16} /> Reproduzindo
              </>
            )}
          </button>
        </div>

        {/* Audio Mute */}
        <div className="control-card">
          <label>Áudio</label>
          <button
            className={`btn-toggle ${videoSettings.muted ? 'active' : ''}`}
            onClick={() => onChange('muted', !videoSettings.muted)}
          >
            {videoSettings.muted ? (
              <>
                <VolumeX size={16} /> Sem Áudio
              </>
            ) : (
              <>
                <Volume2 size={16} /> Com Áudio
              </>
            )}
          </button>
        </div>

        {/* Auto Loop */}
        <div className="control-card">
          <label>Repetição</label>
          <button
            className={`btn-toggle ${videoSettings.loop ? 'active' : ''}`}
            onClick={() => onChange('loop', !videoSettings.loop)}
          >
            <Repeat size={16} /> {videoSettings.loop ? 'Repetir Sempre' : 'Tocar 1 Vez'}
          </button>
        </div>

        {/* Fit mode */}
        <div className="control-card">
          <label>Ajuste de Tela</label>
          <div className="fit-toggle-group">
            <button
              className={`fit-btn ${videoSettings.fit === 'cover' ? 'active' : ''}`}
              onClick={() => onChange('fit', 'cover')}
            >
              <Maximize2 size={14} /> Preencher
            </button>
            <button
              className={`fit-btn ${videoSettings.fit === 'contain' ? 'active' : ''}`}
              onClick={() => onChange('fit', 'contain')}
            >
              <Minimize2 size={14} /> Centralizar
            </button>
          </div>
        </div>
      </div>

      {/* Sliders Section */}
      <div className="sliders-list">
        {/* Opacity */}
        <div className="slider-item">
          <div className="slider-header">
            <span><Eye size={15} /> Opacidade</span>
            <span className="slider-value">{Math.round((videoSettings.opacity ?? 1) * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={videoSettings.opacity ?? 1}
            onChange={(e) => onChange('opacity', parseFloat(e.target.value))}
          />
        </div>

        {/* Blur */}
        <div className="slider-item">
          <div className="slider-header">
            <span><Droplet size={15} /> Desfoque (Blur)</span>
            <span className="slider-value">{videoSettings.blur ?? 0}px</span>
          </div>
          <input
            type="range"
            min="0"
            max="25"
            step="1"
            value={videoSettings.blur ?? 0}
            onChange={(e) => onChange('blur', parseInt(e.target.value, 10))}
          />
        </div>

        {/* Brightness */}
        <div className="slider-item">
          <div className="slider-header">
            <span><Sun size={15} /> Brilho</span>
            <span className="slider-value">{Math.round((videoSettings.brightness ?? 1) * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.2"
            max="2"
            step="0.05"
            value={videoSettings.brightness ?? 1}
            onChange={(e) => onChange('brightness', parseFloat(e.target.value))}
          />
        </div>

        {/* Saturation */}
        <div className="slider-item">
          <div className="slider-header">
            <span><Sliders size={15} /> Saturação</span>
            <span className="slider-value">{Math.round((videoSettings.saturation ?? 1) * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={videoSettings.saturation ?? 1}
            onChange={(e) => onChange('saturation', parseFloat(e.target.value))}
          />
        </div>

        {/* Speed */}
        <div className="slider-item">
          <div className="slider-header">
            <span><FastForward size={15} /> Velocidade</span>
            <span className="slider-value">{videoSettings.speed ?? 1}x</span>
          </div>
          <input
            type="range"
            min="0.25"
            max="2.5"
            step="0.25"
            value={videoSettings.speed ?? 1}
            onChange={(e) => onChange('speed', parseFloat(e.target.value))}
          />
        </div>
      </div>
    </div>
  );
};
