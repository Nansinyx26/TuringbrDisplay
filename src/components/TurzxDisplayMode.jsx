import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Wifi, Clock, Monitor, Send, Sparkles, Check, Layers, Fan, Code, RefreshCw,
  Usb, Film, Move, Settings, Sliders, Palette, Activity, BarChart2, Radio
} from 'lucide-react';
import {
  READY_HUD_GIF_THEMES,
  PRESET_GIFS_DATABASE,
  HUD_MODELS,
  HUD_WIDGETS
} from '../services/UserPreferences';
import { TurzxLink } from '../services/TurzxLink';
import { ThemeStorage } from '../services/ThemeStorage';
import { TurzxAutoConnectBar } from './TurzxAutoConnectBar';

const WIDGET_DISPLAY_MODELS = [
  { id: 'gauge', name: '⭕ Anel Circulo (Gauge)', icon: Radio },
  { id: 'bar', name: '📊 Barra Horizontal (Progress Bar)', icon: Sliders },
  { id: 'value', name: '🔢 Valor Numérico Destaque', icon: Activity },
  { id: 'graph', name: '📈 Gráfico de Histórico', icon: BarChart2 },
  { id: 'clock', name: '🕒 Relógio / Data', icon: Clock }
];

const SENSOR_FIELD_OPTIONS = [
  { id: 'cpuTemp',    label: 'CPU Temp (°C)',         unit: '°C',   max: 100 },
  { id: 'cpuUsage',  label: 'CPU Load (%)',           unit: '%',    max: 100 },
  { id: 'gpuTemp',   label: 'GPU Temp (°C)',          unit: '°C',   max: 110 },
  { id: 'gpuUsage',  label: 'GPU Load (%)',           unit: '%',    max: 100 },
  { id: 'ramPercent',label: 'RAM Uso (%)',            unit: '%',    max: 100 },
  { id: 'ramUsed',   label: 'RAM Usada (GB)',         unit: 'GB',   max: 64  },
  { id: 'fanSpeed',  label: 'Cooler FAN (RPM)',       unit: 'RPM',  max: 3000},
  { id: 'fps',       label: 'Taxa de Quadros (FPS)',  unit: 'FPS',  max: 240 },
  { id: 'netDl',     label: 'Rede Download (MB/s)',   unit: 'MB/s', max: 500 },
  { id: 'netUl',     label: 'Rede Upload (MB/s)',     unit: 'MB/s', max: 100 }
];

// Retorna unidade e max para um campo de sensor
const getSensorMeta = (fieldId) => {
  const meta = SENSOR_FIELD_OPTIONS.find((o) => o.id === fieldId);
  return meta || { unit: '', max: 100 };
};

// Formata o valor do telemetry para exibição
const formatSensorValue = (value, fieldId) => {
  if (value === undefined || value === null) return '--';
  const { unit } = getSensorMeta(fieldId);
  const rounded = typeof value === 'number' ? (Number.isInteger(value) ? value : value.toFixed(1)) : value;
  return `${rounded} ${unit}`.trim();
};

// Calcula porcentagem para gauge/bar (garante 0-100)
const calcPercent = (value, fieldId) => {
  if (value === undefined || value === null) return 50;
  const { max } = getSensorMeta(fieldId);
  return Math.min(100, Math.max(0, (value / max) * 100));
};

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

  // Estado dos widgets customizados (posições X, Y e modelos visuais)
  const [widgetsState, setWidgetsState] = useState({
    clock: { id: 'clock', type: 'clock', x: 270, y: 12, size: 16, color: '#00f0ff' },
    network: { id: 'network', type: 'value', field: 'netDl', x: 12, y: 12, label: 'DL/UL', color: '#38bdf8' },
    cpu: { id: 'cpu', type: 'gauge', field: 'cpuTemp', x: 25, y: 70, label: 'CPU', color: '#00ff8c' },
    core: { id: 'core', type: 'value', field: 'gpuTemp', x: 175, y: 70, label: 'GPU TEMP', color: '#00f0ff' },
    gpu: { id: 'gpu', type: 'gauge', field: 'gpuUsage', x: 325, y: 70, label: 'GPU', color: '#ff0055' },
    fps: { id: 'fps', type: 'value', field: 'fps', x: 195, y: 175, label: 'FPS', color: '#fbbf24' },
    ram: { id: 'ram', type: 'bar', field: 'ramPercent', x: 20, y: 245, label: 'RAM', color: '#a855f7' },
    bgtag: { id: 'bgtag', type: 'value', field: 'fanSpeed', x: 260, y: 248, label: 'FAN RPM', color: '#94a3b8' }
  });

  const [selectedWidgetId, setSelectedWidgetId] = useState(null);
  const [draggingWidget, setDraggingWidget] = useState(null);
  const canvasRef = useRef(null);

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
    ramUsed: 10.8, ramTotal: 32, ramPercent: 34, netDl: 84.2, netUl: 12.5, fanSpeed: 1450, fps: 144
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

  // LÓGICA DE ARRASTAR E SOLTAR (DRAG & DROP) NA TELA 480×320
  const handleStartDrag = (widgetId, e) => {
    e.stopPropagation();
    setSelectedWidgetId(widgetId);
    setDraggingWidget(widgetId);

    const canvasElem = canvasRef.current;
    if (!canvasElem) return;

    const rect = canvasElem.getBoundingClientRect();
    const scaleX = 480 / rect.width;
    const scaleY = 320 / rect.height;

    const startX = e.clientX;
    const startY = e.clientY;
    const initialPos = { ...widgetsState[widgetId] };

    const handleMouseMove = (moveEvent) => {
      const deltaX = Math.round((moveEvent.clientX - startX) * scaleX);
      const deltaY = Math.round((moveEvent.clientY - startY) * scaleY);

      const newX = Math.max(0, Math.min(380, initialPos.x + deltaX));
      const newY = Math.max(0, Math.min(280, initialPos.y + deltaY));

      setWidgetsState((prev) => ({
        ...prev,
        [widgetId]: {
          ...prev[widgetId],
          x: newX,
          y: newY
        }
      }));
    };

    const handleMouseUp = () => {
      setDraggingWidget(null);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Manifesto reconstruído com widgets posicionados
  const manifest = useMemo(() => {
    const baseManifest = TurzxLink.buildManifest({ media: currentVideo, hudStyle, hudLayout: layout, hudModel });
    return {
      ...baseManifest,
      hud: {
        ...baseManifest.hud,
        customWidgets: Object.values(widgetsState).filter((w) => layout[w.id])
      }
    };
  }, [currentVideo, hudStyle, layout, hudModel, widgetsState]);

  const formattedDate = time.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formattedTime = time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Estado do código JSON editável pelo usuário
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState(null);

  useEffect(() => {
    const jsonObj = {
      device: manifest.device.resolution,
      hud: manifest.hud.style,
      campos: manifest.telemetry.fields,
      fundo: manifest.background.file || manifest.background.title || 'circuit-pulse.gif',
      widgets: Object.values(widgetsState)
        .filter((w) => layout[w.id])
        .map((w) => ({ id: w.id, type: w.type, field: w.field, x: w.x, y: w.y }))
    };
    setJsonText(JSON.stringify(jsonObj, null, 2));
    setJsonError(null);
  }, [manifest, widgetsState, layout]);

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

      if (Array.isArray(parsed.widgets)) {
        setWidgetsState((prev) => {
          const next = { ...prev };
          parsed.widgets.forEach((w) => {
            if (next[w.id]) {
              next[w.id] = { ...next[w.id], type: w.type || next[w.id].type, x: w.x ?? next[w.id].x, y: w.y ?? next[w.id].y };
            }
          });
          return next;
        });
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

  // Alterar o modelo do widget selecionado
  const updateSelectedWidget = (key, val) => {
    if (!selectedWidgetId) return;
    setWidgetsState((prev) => ({
      ...prev,
      [selectedWidgetId]: {
        ...prev[selectedWidgetId],
        [key]: val
      }
    }));
  };

  const selectedWidget = selectedWidgetId ? widgetsState[selectedWidgetId] : null;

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
          <h3>Editor Interativo de Widgets & Tela Turzx 3.5" IPS (480×320)</h3>
        </div>
        <div className="action-buttons-group">
          <span className="badge-pill mini">🎯 Clique & Arraste qualquer Widget na tela</span>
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
        {/* ---- MOLDURA INTERATIVA 3.5 IPS (ARRASTAR WIDGETS) ---- */}
        <div className="turzx-bezel-stage">
          <div className="turzx-physical-bezel">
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

            {/* CANVAS INTERATIVO ONDE OS WIDGETS SÃO ARRASTÁVEIS */}
            <div className={`turzx-screen-canvas hud-${hudStyle}`} ref={canvasRef}>
              <div className="screen-background-layer">
                {currentVideo.isGif || currentVideo.type === 'gif' || currentVideo.url?.endsWith('.gif') ? (
                  <img src={currentVideo.url} alt="Screen GIF" className="screen-bg-media" />
                ) : (
                  <video src={currentVideo.url} autoPlay muted loop playsInline className="screen-bg-media" />
                )}
                <div className="screen-overlay-shade"></div>
              </div>

              {/* CAMADA DE WIDGETS DRAGGABLE COM COORDENADAS REAIS X, Y */}
              <div className="screen-hud-layer interactive-drag-layer">
                {Object.values(widgetsState).map((w) => {
                  if (!layout[w.id]) return null;
                  const isSelected = selectedWidgetId === w.id;
                  const isDragging = draggingWidget === w.id;

                  return (
                    <div
                      key={w.id}
                      className={`draggable-hud-widget ${isSelected ? 'selected' : ''} ${isDragging ? 'dragging' : ''}`}
                      style={{
                        position: 'absolute',
                        left: `${w.x}px`,
                        top: `${w.y}px`,
                        cursor: 'grab'
                      }}
                      onMouseDown={(e) => handleStartDrag(w.id, e)}
                    >
                      {/* Alça de Arraste Visual */}
                      <div className="widget-drag-handle" title="Clique e arraste para posicionar">
                        <Move size={10} />
                      </div>

                      {/* Renderização do Modelo do Widget */}
                      {w.type === 'gauge' && (() => {
                        const rawVal = telemetry[w.field];
                        const pct = calcPercent(rawVal, w.field);
                        return (
                          <div className="hud-gauge-card mini-gauge">
                            <div className="ring-graphic" style={{ '--gauge-pct': `${pct * 3.6}deg`, borderColor: w.color }}>
                              <div className="ring-inner">
                                <span className="gauge-val" style={{ color: w.color }}>{formatSensorValue(rawVal, w.field)}</span>
                                <span className="gauge-sub">{w.label || w.id.toUpperCase()}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {w.type === 'bar' && (() => {
                        const rawVal = telemetry[w.field];
                        const pct = calcPercent(rawVal, w.field);
                        return (
                          <div className="hud-bar-item mini-bar" style={{ width: '130px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ color: w.color, fontSize: '9px' }}>{w.label || 'RAM'}</span>
                              <span style={{ color: w.color, fontSize: '9px', fontFamily: 'monospace' }}>{formatSensorValue(rawVal, w.field)}</span>
                            </div>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${pct}%`, background: w.color }}></div>
                            </div>
                          </div>
                        );
                      })()}

                      {w.type === 'clock' && (
                        <div className="hud-clock-box">
                          <Clock size={12} style={{ color: w.color }} />
                          <span>{formattedDate}</span>
                          <strong style={{ color: w.color }}>{formattedTime}</strong>
                        </div>
                      )}

                      {(w.type === 'value' || w.type === 'text') && (
                        <div className="hud-center-core mini-value-box">
                          <span className="core-temp" style={{ color: w.color }}>
                            {w.field ? formatSensorValue(telemetry[w.field], w.field) : (w.text || '--')}
                          </span>
                          <span className="core-label">{w.label || w.id.toUpperCase()}</span>
                        </div>
                      )}

                      {w.type === 'graph' && (() => {
                        const rawVal = telemetry[w.field];
                        const pct = calcPercent(rawVal, w.field);
                        const bars = [40, 70, 55, 90, pct];
                        return (
                          <div className="mini-graph-box" style={{ borderColor: w.color }}>
                            <span style={{ fontSize: '9px', color: w.color }}>{w.label}: {formatSensorValue(rawVal, w.field)}</span>
                            <div className="sparkline-bar-preview">
                              {bars.map((h, i) => (
                                <div key={i} style={{ height: `${h}%`, background: w.color }}></div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Coordenadas X, Y em tempo real no drag */}
                      {isDragging && (
                        <div className="drag-coords-badge">
                          X:{w.x} Y:{w.y}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bezel-footer">
              85 × 55 mm · USB-C · 480×320 nativo · Clique em qualquer bloco para editar o modelo
            </div>
          </div>
        </div>

        {/* ---- INSPETOR E INSPETOR DE MODELO DO WIDGET SELECIONADO ---- */}
        <div className="hud-builder-panel">
          {/* INSPETOR DO WIDGET SELECIONADO NA TELA */}
          {selectedWidget ? (
            <div className="widget-inspector-card">
              <div className="section-header flex-title-between">
                <div className="flex-title">
                  <Settings size={16} className="icon-accent" />
                  <h3>Editar Modelo: <span className="text-primary">{selectedWidget.label || selectedWidget.id.toUpperCase()}</span></h3>
                </div>
                <button className="btn btn-sm btn-secondary" onClick={() => setSelectedWidgetId(null)}>
                  Fechar
                </button>
              </div>

              {/* 1. Trocar Modelo Visual do Widget */}
              <div className="inspector-field-group">
                <label className="inspector-label">Modelo Visual do Widget:</label>
                <div className="widget-model-selector-grid">
                  {WIDGET_DISPLAY_MODELS.map((model) => (
                    <button
                      key={model.id}
                      className={`widget-model-btn ${selectedWidget.type === model.id ? 'active' : ''}`}
                      onClick={() => updateSelectedWidget('type', model.id)}
                    >
                      <span>{model.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Trocar Fonte de Dados / Sensor */}
              <div className="inspector-field-group">
                <label className="inspector-label">Fonte de Leitura do Sensor:</label>
                <select
                  className="inspector-select"
                  value={selectedWidget.field || ''}
                  onChange={(e) => updateSelectedWidget('field', e.target.value)}
                >
                  <option value="">Nenhum / Texto Fixo</option>
                  {SENSOR_FIELD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* 3. Posição Manual X, Y */}
              <div className="inspector-field-group inline-group">
                <div>
                  <label className="inspector-label">Posição X (px):</label>
                  <input
                    type="number"
                    min="0"
                    max="400"
                    className="inspector-input"
                    value={selectedWidget.x}
                    onChange={(e) => updateSelectedWidget('x', parseInt(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="inspector-label">Posição Y (px):</label>
                  <input
                    type="number"
                    min="0"
                    max="280"
                    className="inspector-input"
                    value={selectedWidget.y}
                    onChange={(e) => updateSelectedWidget('y', parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>

              {/* 4. Cor do Widget */}
              <div className="inspector-field-group">
                <label className="inspector-label">Cor de Destaque:</label>
                <div className="color-palette-picker">
                  {['#00f0ff', '#00ff8c', '#a855f7', '#ff0055', '#fbbf24', '#38bdf8', '#ef4444', '#ffffff'].map((color) => (
                    <button
                      key={color}
                      className={`color-swatch-btn ${selectedWidget.color === color ? 'active' : ''}`}
                      style={{ background: color }}
                      onClick={() => updateSelectedWidget('color', color)}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="widget-inspector-hint">
              <Move size={20} className="icon-accent" />
              <span>Clique em qualquer bloco na telinha acima para <strong>alterar seu modelo visual, cor ou dados</strong>.</span>
            </div>
          )}

          {/* MISTURA RÁPIDA DE VÍDEOS E GIFS */}
          <div className="section-header" style={{ marginTop: '16px' }}>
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
