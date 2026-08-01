import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Wifi, Clock, Monitor, Send, Sparkles, Check, Layers, Fan, Code, RefreshCw,
  Usb, Film, Move, Settings, Sliders, Palette, Activity, BarChart2, Radio
} from 'lucide-react';
import {
  READY_HUD_GIF_THEMES,
  PRESET_GIFS_DATABASE,
  PRESET_MP4_DATABASE,
  PRESET_IMAGES_DATABASE,
  HUD_MODELS,
  HUD_WIDGETS,
  SENSOR_FIELDS,
  SENSOR_BY_ID,
  WIDGET_LIBRARY,
  WIDGET_CATEGORIES
} from '../services/UserPreferences';
import { TurzxLink } from '../services/TurzxLink';
import { ThemeStorage } from '../services/ThemeStorage';
import { TurzxAutoConnectBar } from './TurzxAutoConnectBar';

const WIDGET_DISPLAY_MODELS = [
  { id: 'gauge', name: '⭕ Anel Circulo (Gauge)', icon: Radio },
  { id: 'bar', name: '📊 Barra Horizontal (Progress Bar)', icon: Sliders },
  { id: 'value', name: '🔢 Valor Numérico Destaque', icon: Activity },
  { id: 'graph', name: '📈 Gráfico de Histórico', icon: BarChart2 },
  { id: 'clock', name: '🕒 Relógio / Data', icon: Clock },
  { id: 'text', name: '🏷️ Texto Fixo / Etiqueta', icon: Palette }
];

// GIF e JPG entram como <img>; só MP4/WebM viram <video>.
const isStaticMedia = (media) =>
  Boolean(media?.isGif || media?.isImage)
  || ['gif', 'image', 'jpg', 'png', 'webp'].includes(media?.type)
  || /\.(gif|jpe?g|png|webp)$/i.test(media?.url || '');

// Nome curto sugerido para um sensor — usado quando o widget ainda não tem
// nome escolhido à mão pelo usuário.
const getSensorShortName = (fieldId) => SENSOR_BY_ID[fieldId]?.short || '';

// Retorna unidade e max para um campo de sensor
const getSensorMeta = (fieldId) => SENSOR_BY_ID[fieldId] || { unit: '', max: 100 };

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

// Estado inicial dos 50 widgets da biblioteca (posição, modelo e cor padrão).
// Todos existem sempre; o layout do HUD decide quais aparecem na telinha.
const buildInitialWidgets = () => WIDGET_LIBRARY.reduce((acc, w) => {
  acc[w.id] = {
    id: w.id,
    type: w.type,
    field: w.field || '',
    label: w.label,
    text: w.text || '',
    color: w.color,
    x: w.x,
    y: w.y
  };
  return acc;
}, {});

// Telemetria simulada da prévia: cada sensor anda dentro da própria faixa.
const buildInitialTelemetry = () => SENSOR_FIELDS.reduce((acc, s) => {
  const [min, max] = s.sim;
  acc[s.id] = Math.round(((min + max) / 2) * 10) / 10;
  return acc;
}, {});

const driftTelemetry = (prev) => {
  const next = { ...prev };
  SENSOR_FIELDS.forEach((s) => {
    const [min, max] = s.sim;
    const span = max - min;
    const step = (Math.random() - 0.5) * span * 0.18;
    const value = Math.min(max, Math.max(min, (prev[s.id] ?? (min + max) / 2) + step));
    next[s.id] = span > 20 ? Math.round(value) : Math.round(value * 10) / 10;
  });
  return next;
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

  // Estado dos 50 widgets da biblioteca (posições X, Y, modelo, cor e nome)
  const [widgetsState, setWidgetsState] = useState(buildInitialWidgets);

  const [selectedWidgetId, setSelectedWidgetId] = useState(null);
  const [draggingWidget, setDraggingWidget] = useState(null);
  const [widgetCategory, setWidgetCategory] = useState('Todos');
  const [widgetSearch, setWidgetSearch] = useState('');
  const [bgFormat, setBgFormat] = useState('gif');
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

  // Telemetria simulada para a prévia do navegador (o agente do PC substitui
  // esses valores quando a telinha está conectada de verdade).
  const [telemetry, setTelemetry] = useState(buildInitialTelemetry);

  const hudStyle = hud.style;
  const layout = hud.layout;
  const hudArt = hud.art || null;
  const baseModel = HUD_MODELS.find((m) => m.id === hudStyle) || HUD_MODELS[0];

  // A arte escolhida em Arts & HUDs manda nas cores; sem arte, vale o modelo.
  const hudModel = useMemo(() => (
    hudArt
      ? { ...baseModel, name: hudArt.name, accent: hudArt.accent, secondary: hudArt.secondary, artId: hudArt.id }
      : baseModel
  ), [hudArt, baseModel]);

  // Ao aplicar uma arte, os widgets assumem a paleta dela — exceto os que o
  // usuário pintou à mão no inspetor.
  useEffect(() => {
    if (!hudArt) return;
    setWidgetsState((prev) => {
      const next = {};
      Object.values(prev).forEach((w, index) => {
        next[w.id] = w.customColor
          ? w
          : { ...w, color: index % 2 === 0 ? hudArt.accent : hudArt.secondary };
      });
      return next;
    });
  }, [hudArt]);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTelemetry(driftTelemetry), 2000);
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
        .map((w) => ({
          id: w.id,
          type: w.type,
          field: w.field,
          label: w.label || '',
          text: w.text || '',
          color: w.color,
          x: w.x,
          y: w.y
        }))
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
            if (!next[w.id]) return;
            const current = next[w.id];
            const hasLabel = typeof w.label === 'string' && w.label.trim().length > 0;
            next[w.id] = {
              ...current,
              type: w.type || current.type,
              field: w.field ?? current.field,
              label: hasLabel ? w.label : current.label,
              customLabel: hasLabel ? true : current.customLabel,
              text: typeof w.text === 'string' ? w.text : current.text,
              color: w.color || current.color,
              x: w.x ?? current.x,
              y: w.y ?? current.y
            };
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
    setWidgetsState((prev) => {
      const current = prev[selectedWidgetId];
      const next = { ...current, [key]: val };

      if (key === 'label') {
        // Nome digitado à mão passa a mandar: trocar de sensor não o sobrescreve.
        next.customLabel = val.trim().length > 0;
      }

      if (key === 'color') {
        // Cor manual sobrevive à troca de arte em Arts & HUDs.
        next.customColor = true;
      }

      // Trocar o sensor renomeia o widget enquanto o nome ainda for automático.
      if (key === 'field' && !current.customLabel) {
        next.label = getSensorShortName(val) || current.label || current.id.toUpperCase();
      }

      return { ...prev, [selectedWidgetId]: next };
    });
  };

  // Devolve o nome do widget ao modo automático (segue o sensor de novo)
  const resetSelectedWidgetLabel = () => {
    if (!selectedWidgetId) return;
    setWidgetsState((prev) => {
      const current = prev[selectedWidgetId];
      return {
        ...prev,
        [selectedWidgetId]: {
          ...current,
          customLabel: false,
          label: getSensorShortName(current.field) || current.id.toUpperCase()
        }
      };
    });
  };

  const selectedWidget = selectedWidgetId ? widgetsState[selectedWidgetId] : null;

  // Biblioteca filtrada por categoria + busca (nome, sensor ou id)
  const filteredWidgets = useMemo(() => {
    const term = widgetSearch.trim().toLowerCase();
    return WIDGET_LIBRARY.filter((w) => {
      if (widgetCategory !== 'Todos' && w.category !== widgetCategory) return false;
      if (!term) return true;
      const sensorLabel = SENSOR_BY_ID[w.field]?.label || '';
      return `${w.name} ${w.id} ${w.category} ${sensorLabel}`.toLowerCase().includes(term);
    });
  }, [widgetCategory, widgetSearch]);

  const activeWidgetCount = useMemo(
    () => WIDGET_LIBRARY.filter((w) => layout[w.id]).length,
    [layout]
  );

  // Fundos rápidos no formato escolhido (as 50 cenas existem nos três)
  const quickBackgrounds = bgFormat === 'mp4'
    ? PRESET_MP4_DATABASE
    : bgFormat === 'jpg' ? PRESET_IMAGES_DATABASE : PRESET_GIFS_DATABASE;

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
              <span className="bezel-brand">
                TURZX 3.5" IPS HARDWARE
                {hudArt && (
                  <em className="bezel-art-name" style={{ color: hudArt.accent }}> · {hudArt.name}</em>
                )}
              </span>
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
            <div
              className={`turzx-screen-canvas hud-${hudStyle}${hudArt ? ' has-hud-art' : ''}`}
              ref={canvasRef}
              style={{ '--hud-accent': hudModel.accent, '--hud-secondary': hudModel.secondary }}
            >
              <div className="screen-background-layer">
                {isStaticMedia(currentVideo) ? (
                  <img src={currentVideo.url} alt={currentVideo.title || 'Fundo da telinha'} className="screen-bg-media" />
                ) : (
                  <video
                    key={currentVideo.url}
                    src={currentVideo.url}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="screen-bg-media"
                  />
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
                            <div
                              className="ring-graphic"
                              style={{
                                '--gauge-pct': `${pct * 3.6}deg`,
                                borderColor: w.color,
                                // O anel usa a cor do widget: é o que faz a arte
                                // aplicada aparecer de fato na telinha.
                                background: `conic-gradient(${w.color} ${pct * 3.6}deg, rgba(255,255,255,0.1) 0deg)`,
                                boxShadow: `0 0 14px ${w.color}55`
                              }}
                            >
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
                          {w.customLabel && w.label && (
                            <span className="clock-custom-label" style={{ color: w.color }}>{w.label}</span>
                          )}
                          <span>{formattedDate}</span>
                          <strong style={{ color: w.color }}>{formattedTime}</strong>
                        </div>
                      )}

                      {(w.type === 'value' || w.type === 'text') && (
                        <div className="hud-center-core mini-value-box">
                          <span className="core-temp" style={{ color: w.color }}>
                            {w.field
                              ? formatSensorValue(telemetry[w.field], w.field)
                              : (w.text || (w.id === 'bgtag' ? currentVideo.title : '--'))}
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
                  {SENSOR_FIELDS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}{opt.unit ? ` (${opt.unit})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2b. Nome exibido no widget */}
              <div className="inspector-field-group">
                <label className="inspector-label" htmlFor="widget-label-input">
                  Nome exibido no Widget:
                </label>
                <div className="inline-group">
                  <input
                    id="widget-label-input"
                    type="text"
                    className="inspector-input"
                    maxLength={18}
                    placeholder={getSensorShortName(selectedWidget.field) || selectedWidget.id.toUpperCase()}
                    value={selectedWidget.label || ''}
                    onChange={(e) => updateSelectedWidget('label', e.target.value)}
                  />
                  <button
                    className="btn btn-sm btn-secondary"
                    title="Voltar ao nome automático do sensor"
                    onClick={resetSelectedWidgetLabel}
                  >
                    Auto
                  </button>
                </div>
                <small className="inspector-hint">
                  {selectedWidget.customLabel
                    ? 'Nome fixo: trocar o sensor não altera este texto.'
                    : 'Nome automático: acompanha o sensor escolhido.'}
                </small>
              </div>

              {/* 2c. Texto fixo quando o widget não lê sensor */}
              {!selectedWidget.field && (selectedWidget.type === 'value' || selectedWidget.type === 'text') && (
                <div className="inspector-field-group">
                  <label className="inspector-label" htmlFor="widget-text-input">
                    Texto Fixo exibido:
                  </label>
                  <input
                    id="widget-text-input"
                    type="text"
                    className="inspector-input"
                    maxLength={14}
                    placeholder="--"
                    value={selectedWidget.text || ''}
                    onChange={(e) => updateSelectedWidget('text', e.target.value)}
                  />
                </div>
              )}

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

          {/* MISTURA RÁPIDA DE FUNDOS — 50 cenas em 3 formatos */}
          <div className="section-header flex-title-between" style={{ marginTop: '16px' }}>
            <div className="flex-title">
              <Film size={16} className="icon-accent" />
              <h3>Misturar Fundo ({quickBackgrounds.length})</h3>
            </div>
            <div className="widget-category-tabs">
              {[
                { id: 'gif', label: 'GIF' },
                { id: 'mp4', label: 'MP4' },
                { id: 'jpg', label: 'Imagem' }
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  className={`category-tab mini ${bgFormat === fmt.id ? 'active' : ''}`}
                  onClick={() => setBgFormat(fmt.id)}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="quick-bg-selector-grid">
            {quickBackgrounds.map((media) => {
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

          {/* BIBLIOTECA DE WIDGETS — ligar um bloco o coloca na telinha */}
          <div className="section-header flex-title-between" style={{ marginTop: '16px' }}>
            <div className="flex-title">
              <Layers size={16} className="icon-accent" />
              <h3>Biblioteca de Widgets ({WIDGET_LIBRARY.length})</h3>
            </div>
            <span className="badge-pill mini">{activeWidgetCount} na telinha</span>
          </div>

          <div className="widget-library-toolbar">
            <input
              type="search"
              className="inspector-input widget-search"
              placeholder="Buscar widget ou sensor…"
              value={widgetSearch}
              onChange={(e) => setWidgetSearch(e.target.value)}
            />
            <div className="widget-category-tabs">
              {WIDGET_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  className={`category-tab mini ${widgetCategory === cat ? 'active' : ''}`}
                  onClick={() => setWidgetCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="hud-widget-list widget-library-list">
            {filteredWidgets.map((widget) => {
              const on = Boolean(layout[widget.id]);
              const sensor = SENSOR_BY_ID[widget.field];
              return (
                <label key={widget.id} className={`hud-widget-toggle ${on ? 'on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => {
                      onToggleHudWidget(widget.id);
                      if (!on) setSelectedWidgetId(widget.id);
                    }}
                  />
                  <span className="widget-toggle-body">
                    <strong style={{ color: on ? widget.color : undefined }}>{widget.name}</strong>
                    <small>
                      {WIDGET_DISPLAY_MODELS.find((m) => m.id === widget.type)?.name.split(' ')[0] || '•'}
                      {' '}{sensor ? sensor.label : 'Texto fixo'}
                    </small>
                  </span>
                </label>
              );
            })}
            {filteredWidgets.length === 0 && (
              <p className="widget-library-empty">Nenhum widget encontrado para “{widgetSearch}”.</p>
            )}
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
