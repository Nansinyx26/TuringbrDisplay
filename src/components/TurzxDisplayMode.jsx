import React, { useState, useEffect, useMemo } from 'react';
import { Wifi, Clock, Monitor, Send, Sparkles, Check, Layers, Fan, Code, RefreshCw, Usb, Film, Image as ImageIcon } from 'lucide-react';
import {
  READY_HUD_GIF_THEMES,
  PRESET_GIFS_DATABASE,
  HUD_MODELS,
  HUD_WIDGETS
} from '../services/UserPreferences';
import { TurzxLink } from '../services/TurzxLink';
import { ThemeStorage } from '../services/ThemeStorage';
import { TurzxAutoConnectBar } from './TurzxAutoConnectBar';

export const TurzxDisplayMode = ({
  currentVideo,
  hud,
  onChangeHudStyle,
  onToggleHudWidget,
  onToggleAutoSync,
  onApplyVideo,
  onNavigateToGuide
}) => {
  const [time, setTime] = useState(new Date());
  const [toastMsg, setToastMsg] = useState(null);
  const [usbConnected, setUsbConnected] = useState(TurzxLink.isConnected());

  // Monitorar conexão USB em tempo real
  useEffect(() => {
    const unsubscribe = TurzxLink.subscribe(({ connected }) => {
      setUsbConnected(connected);
    });
    return unsubscribe;
  }, []);

  const handleConnectUsb = async () => {
    try {
      await TurzxLink.connect();
      setToastMsg('⚡ Telinha USB Conectada com Sucesso!');
      setTimeout(() => setToastMsg(null), 3500);
    } catch (err) {
      if (err.code !== 'CANCELLED') {
        setToastMsg(`Erro USB: ${err.message}`);
        setTimeout(() => setToastMsg(null), 4000);
      }
    }
  };

  // Telemetria simulada para a prévia do navegador
  const [telemetry, setTelemetry] = useState({
    cpuTemp: 42, cpuUsage: 35, gpuTemp: 48, gpuUsage: 52,
    ramUsed: 10.8, ramTotal: 32, netDl: 84.2, netUl: 12.5, fanSpeed: 1450, fps: 144
  });

  const hudStyle = hud.style;
  const layout = hud.layout;
  const hudModel = HUD_MODELS.find((m) => m.id === hudStyle) || HUD_MODELS[0];

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setTelemetry((prev) => ({
        ...prev,
        cpuTemp: Math.min(85, Math.max(35, prev.cpuTemp + Math.floor(Math.random() * 5) - 2)),
        cpuUsage: Math.min(100, Math.max(10, prev.cpuUsage + Math.floor(Math.random() * 7) - 3)),
        gpuTemp: Math.min(90, Math.max(38, prev.gpuTemp + Math.floor(Math.random() * 5) - 2)),
        gpuUsage: Math.min(100, Math.max(15, prev.gpuUsage + Math.floor(Math.random() * 9) - 4)),
        fanSpeed: Math.min(2600, Math.max(900, prev.fanSpeed + Math.floor(Math.random() * 121) - 60)),
        fps: Math.min(240, Math.max(60, prev.fps + Math.floor(Math.random() * 7) - 3)),
        netDl: parseFloat(Math.max(1, prev.netDl + Math.random() * 10 - 5).toFixed(1)),
        netUl: parseFloat(Math.max(0.5, prev.netUl + Math.random() * 3 - 1.5).toFixed(1))
      }));
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // Manifesto reconstruído a cada troca de HUD/fundo — é o que sobe pela USB
  const manifest = useMemo(
    () => TurzxLink.buildManifest({ media: currentVideo, hudStyle, hudLayout: layout, hudModel }),
    [currentVideo, hudStyle, layout, hudModel]
  );

  const formattedDate = time.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formattedTime = time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Estado do código JSON editável pelo usuário
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState(null);

  // Sincronizar o JSON editável com o manifesto dinâmico
  useEffect(() => {
    const jsonObj = {
      device: manifest.device.resolution,
      hud: manifest.hud.style,
      campos: manifest.telemetry.fields,
      fundo: manifest.background.file || manifest.background.title || 'circuit-pulse.gif'
    };
    setJsonText(JSON.stringify(jsonObj, null, 2));
    setJsonError(null);
  }, [manifest]);

  const toast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleApplyCombo = (combo) => {
    onChangeHudStyle(combo.hudStyle);
    const media = PRESET_GIFS_DATABASE.find((g) => g.id === combo.gifId);
    if (media) onApplyVideo(media);
    toast(`Tema "${combo.name}" montado na telinha.`);
  };

  const handleApplyCustomJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonError(null);

      if (Array.isArray(parsed.campos)) {
        HUD_WIDGETS.forEach((widget) => {
          const isEnabled = parsed.campos.includes(widget.id);
          if (Boolean(layout[widget.id]) !== isEnabled) {
            onToggleHudWidget(widget.id);
          }
        });
      }

      if (parsed.hud && parsed.hud !== hudStyle) {
        onChangeHudStyle(parsed.hud);
      }

      toast('Código JSON editado e aplicado com sucesso ao HUD!');
    } catch (err) {
      setJsonError(`Erro de Sintaxe no JSON: ${err.message}`);
    }
  };

  const handleExportPackage = () => {
    const slug = (currentVideo.title || 'tema').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    ThemeStorage.downloadJSON(manifest, `turzx-${hudStyle}-${slug}.json`);

    if (currentVideo.isLocal && currentVideo.url) {
      const a = document.createElement('a');
      a.href = currentVideo.url;
      a.download = `${currentVideo.id}.gif`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    toast('Pacote exportado: manifesto JSON + GIF 480×320.');
  };

  return (
    <div className="turzx-display-mode-container">
      {toastMsg && (
        <div className="upload-toast success">
          <Check size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      <TurzxAutoConnectBar
        manifest={manifest}
        autoSync={hud.autoSync}
        onToggleAutoSync={onToggleAutoSync}
        onExportPackage={handleExportPackage}
      />

      <div className="section-header flex-title-between">
        <div className="flex-title">
          <Monitor size={20} className="icon-accent" />
          <h3>Montagem do HUD & Mistura de Mídias — Turzx 3.5" IPS (480×320)</h3>
        </div>
        <div className="action-buttons-group">
          <span className="badge-pill mini">Prévia 1:1 em pixels reais</span>
          {onNavigateToGuide && (
            <button
              className="btn btn-primary btn-glow-pulse"
              onClick={onNavigateToGuide}
              title="Transmitir este tema montado para a sua telinha física"
            >
              <Send size={15} /> 🚀 Usar Este Tema na Telinha Física
            </button>
          )}
        </div>
      </div>

      {/* ---- Seletor de Modelo de HUD ---- */}
      <div className="hud-model-picker">
        {HUD_MODELS.map((model) => (
          <button
            key={model.id}
            className={`hud-model-card ${hudStyle === model.id ? 'active' : ''}`}
            style={{ '--model-accent': model.accent, '--model-secondary': model.secondary }}
            onClick={() => onChangeHudStyle(model.id)}
          >
            <div className="hud-model-swatch">
              <span style={{ background: model.accent }}></span>
              <span style={{ background: model.secondary }}></span>
            </div>
            <strong>{model.name}</strong>
            <small>{model.description}</small>
            {hudStyle === model.id && <span className="hud-model-check"><Check size={13} /> Montado</span>}
          </button>
        ))}
      </div>

      <div className="turzx-build-area">
        {/* ---- Moldura do Hardware Turzx 3.5 ---- */}
        <div className="turzx-bezel-stage">
          <div className="turzx-physical-bezel">
            {/* CABEÇALHO DA TELINHA COM STATUS USB VIVO */}
            <div className="bezel-header">
              <span className="bezel-brand">TURZX 3.5" IPS HARDWARE</span>
              <div className="bezel-header-right">
                {usbConnected ? (
                  <span className="bezel-status connected" title="Telinha USB Conectada">
                    🟢 USB CONECTADO (115200 Baud)
                  </span>
                ) : (
                  <button className="bezel-status disconnected" onClick={handleConnectUsb} title="Clique para conectar via USB">
                    🔌 USB DESCONECTADO (Conectar)
                  </button>
                )}
                <span className="bezel-resolution">480 × 320 px</span>
              </div>
            </div>

            <div className={`turzx-screen-canvas hud-${hudStyle}`}>
              <div className="screen-background-layer">
                {currentVideo.isGif || currentVideo.type === 'gif' || currentVideo.url?.endsWith('.gif') ? (
                  <img src={currentVideo.url} alt="Screen GIF" className="screen-bg-media" />
                ) : (
                  <video src={currentVideo.url} autoPlay muted loop playsInline className="screen-bg-media" />
                )}
                <div className="screen-overlay-shade"></div>
              </div>

              <div className="screen-hud-layer">
                {(layout.network || layout.clock) && (
                  <div className="hud-top-bar">
                    {layout.network ? (
                      <div className="hud-network-box">
                        <Wifi size={12} />
                        <span>DL {telemetry.netDl}</span>
                        <span>UL {telemetry.netUl} MB/s</span>
                      </div>
                    ) : <span />}
                    {layout.clock && (
                      <div className="hud-clock-box">
                        <Clock size={12} />
                        <span>{formattedDate}</span>
                        <strong>{formattedTime}</strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="hud-main-grid">
                  {layout.cpu ? (
                    <div className="hud-gauge-card">
                      <div className="ring-graphic" style={{ '--gauge-pct': `${telemetry.cpuUsage * 3.6}deg` }}>
                        <div className="ring-inner">
                          <span className="gauge-val">{telemetry.cpuTemp}°C</span>
                          <span className="gauge-sub">CPU</span>
                        </div>
                      </div>
                      <span className="gauge-status">{telemetry.cpuUsage}% LOAD</span>
                    </div>
                  ) : <span />}

                  {layout.core ? (
                    <div className="hud-center-core">
                      <div className="core-circle">
                        <span className="core-temp">{telemetry.gpuTemp}°C</span>
                        <span className="core-label">GPU TEMP</span>
                      </div>
                      <div className="core-specs">
                        {layout.fps && <span>FPS: {telemetry.fps}</span>}
                        <span>RAM {telemetry.ramUsed}/{telemetry.ramTotal}GB</span>
                        {layout.fan && <span>FAN {telemetry.fanSpeed} RPM</span>}
                      </div>
                    </div>
                  ) : <span />}

                  {layout.gpu ? (
                    <div className="hud-gauge-card">
                      <div className="ring-graphic gpu-ring" style={{ '--gauge-pct': `${telemetry.gpuUsage * 3.6}deg` }}>
                        <div className="ring-inner">
                          <span className="gauge-val">{telemetry.gpuUsage}%</span>
                          <span className="gauge-sub">GPU</span>
                        </div>
                      </div>
                      <span className="gauge-status">VRAM: 8.2GB</span>
                    </div>
                  ) : <span />}
                </div>

                {(layout.ram || layout.bgtag) && (
                  <div className="hud-bottom-bar">
                    {layout.ram ? (
                      <div className="hud-bar-item">
                        <span>RAM</span>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${(telemetry.ramUsed / telemetry.ramTotal) * 100}%` }}></div>
                        </div>
                      </div>
                    ) : <span />}
                    {layout.bgtag && (
                      <div className="hud-video-tag">
                        <span>BG: {currentVideo.title}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="bezel-footer">85 × 55 mm · USB-C · 480×320 nativo</div>
          </div>
        </div>

        {/* ---- PAINEL DE MONTAGEM, MISTURA DE MÍDIAS E EDITOR JSON ---- */}
        <div className="hud-builder-panel">
          {/* MISTURA RÁPIDA DE VÍDEOS E GIFS */}
          <div className="section-header">
            <div className="flex-title">
              <Film size={16} className="icon-accent" />
              <h3>Misturar Fundo (GIFs & Vídeos)</h3>
            </div>
            <span className="badge-pill mini">{currentVideo.title}</span>
          </div>

          <div className="quick-bg-selector-grid">
            {PRESET_GIFS_DATABASE.map((media) => {
              const isSelected = currentVideo.id === media.id || currentVideo.url === media.url;
              return (
                <div
                  key={media.id}
                  className={`quick-bg-thumb ${isSelected ? 'selected' : ''}`}
                  onClick={() => onApplyVideo(media)}
                  title={`Misturar "${media.title}" com o HUD atual`}
                >
                  <img src={media.previewUrl} alt={media.title} />
                  <span className="quick-thumb-title">{media.title}</span>
                  {isSelected && <span className="quick-thumb-check"><Check size={12} /></span>}
                </div>
              );
            })}
          </div>

          <div className="section-header" style={{ marginTop: '16px' }}>
            <div className="flex-title">
              <Layers size={16} className="icon-accent" />
              <h3>Blocos de Telemetria do HUD</h3>
            </div>
          </div>

          <div className="hud-widget-list">
            {HUD_WIDGETS.map((widget) => (
              <label key={widget.id} className={`hud-widget-toggle ${layout[widget.id] ? 'on' : ''}`}>
                <input
                  type="checkbox"
                  checked={Boolean(layout[widget.id])}
                  onChange={() => onToggleHudWidget(widget.id)}
                />
                <span>{widget.label}</span>
              </label>
            ))}
          </div>

          {/* EDITOR DE CÓDIGO JSON */}
          <div className="manifest-preview">
            <div className="manifest-head flex-title-between">
              <span className="flex-title"><Code size={14} /> Código JSON do Tema (Editável)</span>
              <button className="btn btn-sm btn-primary" onClick={handleApplyCustomJson}>
                <Check size={13} /> Aplicar Alterações
              </button>
            </div>

            {jsonError && (
              <div className="upload-toast error" style={{ margin: '8px 0', fontSize: '0.78rem' }}>
                <span>{jsonError}</span>
              </div>
            )}

            <textarea
              className="json-code-textarea"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={7}
              spellCheck={false}
            />
          </div>
        </div>
      </div>

      {/* ---- Combos prontos ---- */}
      <div className="ready-combos-section">
        <div className="section-header">
          <div className="flex-title">
            <Sparkles size={18} className="icon-accent" />
            <h3>Temas Prontos: HUD + GIF ({READY_HUD_GIF_THEMES.length})</h3>
          </div>
          <span className="badge-pill mini">Pacote nativo 480×320</span>
        </div>

        <div className="ready-combos-grid">
          {READY_HUD_GIF_THEMES.map((combo) => {
            const isActive = currentVideo.id === combo.gifId && hudStyle === combo.hudStyle;
            return (
              <div
                key={combo.id}
                className={`combo-theme-card ${isActive ? 'active' : ''}`}
                onClick={() => handleApplyCombo(combo)}
              >
                <div className="combo-preview-media">
                  <img src={combo.gifUrl} alt={combo.name} className="combo-gif-img" loading="lazy" />
                  <div className="combo-hud-overlay-mini">
                    <span className="mini-hud-tag">{combo.hudStyle.toUpperCase()} HUD</span>
                    <span className="mini-temp-badge">{combo.resolution}</span>
                  </div>
                </div>

                <div className="combo-info">
                  <h4>{combo.name}</h4>
                  <p>{combo.description}</p>
                </div>

                <button className={`btn-apply-combo ${isActive ? 'active' : ''}`}>
                  {isActive ? (
                    <><Check size={14} /> Ativo na telinha</>
                  ) : (
                    <><Send size={13} /> Montar na telinha</>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
