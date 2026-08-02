import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Play, Square, Palette, Image, Sliders, Volume2, Usb, Download } from 'lucide-react';
import {
  SCREEN_ROTATIONS,
  READY_HUD_GIF_THEMES,
  HUD_MODELS,
  screenSizeFor
} from '../services/UserPreferences';
import {
  ESTILOS_BARRA_STATUS,
  SLOTS_USER_DEFINE,
  BRILHO_MIN,
  BRILHO_MAX,
  montarWidgetsClassicos
} from '../services/temaClassico';
import {
  buildInitialTelemetry,
  driftTelemetry,
  formatSensorValue,
  calcPercent
} from '../services/telemetria';
import { TurzxLink } from '../services/TurzxLink';
import { ThemeStorage } from '../services/ThemeStorage';

// GIF e JPG entram como <img>; só MP4/WebM viram <video>.
const ehMidiaEstatica = (media) =>
  Boolean(media?.isGif || media?.isImage)
  || ['gif', 'image', 'jpg', 'png', 'webp'].includes(media?.type)
  || /\.(gif|jpe?g|png|webp)$/i.test(media?.url || '');

/**
 * Painel Clássico — a janela do app original da telinha, em português.
 *
 * Mesmos controles, mesma ordem: rotação, fundo de texto, tema, os slots
 * userDefine, brilho, as duas barras de status, os botões de configuração e a
 * coluna Executar / Parar / Editor de Temas.
 *
 * A diferença é que aqui nada é decorativo: cada controle grava na config do
 * painel e sai no mesmo manifesto que o agente (`agent/`) já sabe desenhar.
 */
export const PainelClassico = ({
  config,
  onAlterarClassico,
  onChangeRotation,
  onApplyVideo,
  onChangeHudStyle,
  onNavegar
}) => {
  const classico = config.classico;
  const tela = screenSizeFor(config.hud.rotation);

  const [telemetria, setTelemetria] = useState(buildInitialTelemetry);
  const [agora, setAgora] = useState(new Date());
  const [executando, setExecutando] = useState(false);
  const [status, setStatus] = useState({ tipo: 'idle', msg: 'Parado. Clique em Executar para transmitir.' });
  const ultimoEnvioRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setTelemetria(driftTelemetry), 2000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Cabo arrancado no meio da transmissão para o laço de envio: sem isso o
  // painel continuaria dizendo "transmitindo" com a porta já fechada.
  useEffect(() => TurzxLink.subscribe(({ connected }) => {
    if (connected) return;
    setExecutando(false);
    ultimoEnvioRef.current = null;
    setStatus({ tipo: 'warn', msg: 'Telinha desconectada do USB — transmissão parada.' });
  }), []);

  const widgets = useMemo(
    () => montarWidgetsClassicos(classico, config.hud.rotation),
    [classico, config.hud.rotation]
  );

  const modelo = HUD_MODELS.find((m) => m.id === config.hud.style) || HUD_MODELS[0];

  const manifesto = useMemo(() => {
    const base = TurzxLink.buildManifest({
      media: config.video,
      hudStyle: config.hud.style,
      // O layout clássico não usa a biblioteca de blocos: os widgets abaixo são
      // a tela inteira, então o mapa de ligados vai vazio de propósito.
      hudLayout: {},
      hudModel: modelo,
      rotation: config.hud.rotation,
      classico
    });
    return { ...base, hud: { ...base.hud, preset: 'classico', customWidgets: widgets } };
  }, [config.video, config.hud.style, config.hud.rotation, modelo, classico, widgets]);

  const enviar = useCallback(async (silencioso) => {
    if (!TurzxLink.isConnected()) return;
    try {
      await TurzxLink.send(manifesto);
      ultimoEnvioRef.current = JSON.stringify(manifesto);
      setStatus({ tipo: 'ok', msg: `Transmitindo em ${tela.width}×${tela.height} · brilho ${classico.brilho}%.` });
    } catch (erro) {
      setExecutando(false);
      if (!silencioso) setStatus({ tipo: 'erro', msg: erro.message });
    }
  }, [manifesto, tela.width, tela.height, classico.brilho]);

  // Executando = toda alteração vai para a telinha, como o laço do app original.
  useEffect(() => {
    if (!executando) return;
    const serializado = JSON.stringify(manifesto);
    if (serializado === ultimoEnvioRef.current) return;
    enviar(true);
  }, [executando, manifesto, enviar]);

  const aoExecutar = async () => {
    try {
      if (!TurzxLink.isConnected()) await TurzxLink.connect();
      setExecutando(true);
      ultimoEnvioRef.current = null;
      setStatus({ tipo: 'ok', msg: 'Porta aberta. Transmitindo o tema clássico…' });
    } catch (erro) {
      setExecutando(false);
      setStatus({ tipo: erro.code === 'CANCELLED' ? 'idle' : 'erro', msg: erro.message });
    }
  };

  const aoParar = () => {
    setExecutando(false);
    ultimoEnvioRef.current = null;
    setStatus({ tipo: 'idle', msg: 'Transmissão parada. A porta continua aberta.' });
  };

  const aoBipar = async () => {
    if (!TurzxLink.isConnected()) {
      setStatus({ tipo: 'warn', msg: 'Conecte a telinha (Executar) antes de mandar o bipe.' });
      return;
    }
    try {
      await TurzxLink.send({ format: 'turzx-command', version: '1.0', command: 'beep' });
      setStatus({ tipo: 'ok', msg: 'Comando de bipe enviado — só apita se a sua telinha tiver buzzer.' });
    } catch (erro) {
      setStatus({ tipo: 'erro', msg: erro.message });
    }
  };

  const aoExportar = () => {
    ThemeStorage.downloadJSON(manifesto, `turzx-classico-${tela.width}x${tela.height}.json`);
    setStatus({ tipo: 'ok', msg: 'Manifesto do tema clássico exportado.' });
  };

  const aoTrocarTema = (comboId) => {
    const combo = READY_HUD_GIF_THEMES.find((c) => c.id === comboId);
    if (!combo) return;
    onChangeHudStyle(combo.hudStyle);
    onApplyVideo({
      id: combo.gifId,
      sceneId: combo.gifId,
      title: combo.gifTitle,
      category: combo.category,
      url: combo.gifUrl,
      previewUrl: combo.previewUrl,
      type: 'gif',
      format: 'gif',
      isGif: true,
      isLocal: true,
      resolution: combo.resolution
    });
  };

  const alterarBarra = (qual, chave, valor) => {
    onAlterarClassico({ [qual]: { ...classico[qual], [chave]: valor } });
  };

  const [slotAberto, setSlotAberto] = useState(SLOTS_USER_DEFINE[0].id);
  const slot = SLOTS_USER_DEFINE.find((s) => s.id === slotAberto) || SLOTS_USER_DEFINE[0];

  const temaAtual = READY_HUD_GIF_THEMES.find((c) => c.gifId === config.video.sceneId)?.id || '';
  const corFrente = classico.barraFrente.estilo === 'oculta' ? 'transparent' : classico.barraFrente.cor;
  const corFundo = classico.barraFundo.estilo === 'oculta' ? 'transparent' : classico.barraFundo.cor;

  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="classico-janela">
      <div className="classico-titulo">
        <Usb size={15} />
        <span>Telinha Turzx 3.5" IPS — Painel Clássico</span>
        <small>cópia da janela do app original, em português</small>
      </div>

      <div className="classico-corpo">
        {/* ---- COLUNA 1: os controles, na mesma ordem do original ---- */}
        <div className="classico-controles">
          <div className="classico-linha">
            <label htmlFor="classico-rotacao">Rotação da tela</label>
            <select
              id="classico-rotacao"
              className="classico-select"
              value={config.hud.rotation}
              onChange={(e) => onChangeRotation(Number(e.target.value))}
            >
              {SCREEN_ROTATIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.short} · {r.posture === 'portrait' ? 'de pé' : 'deitada'}</option>
              ))}
            </select>

            <label className="classico-check">
              <input
                type="checkbox"
                checked={classico.fundoDeTexto}
                onChange={(e) => onAlterarClassico({ fundoDeTexto: e.target.checked })}
              />
              <span>Ativar fundo do texto</span>
            </label>
          </div>

          <div className="classico-linha">
            <label htmlFor="classico-tema">Tema</label>
            <select
              id="classico-tema"
              className="classico-select largo"
              value={temaAtual}
              onChange={(e) => aoTrocarTema(e.target.value)}
            >
              <option value="">— escolher tema —</option>
              {READY_HUD_GIF_THEMES.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Slots userDefine: escolhe o slot na esquerda, digita o nome da peça
              na direita — exatamente como o original. */}
          <div className="classico-linha">
            <select
              className="classico-select"
              aria-label="Slot de nome"
              value={slotAberto}
              onChange={(e) => setSlotAberto(e.target.value)}
            >
              {SLOTS_USER_DEFINE.map((s) => (
                <option key={s.id} value={s.id}>{s.nome}</option>
              ))}
            </select>
            <input
              type="text"
              className="classico-input largo"
              maxLength={24}
              placeholder={slot.exemplo}
              aria-label={`Nome da ${slot.peca}`}
              value={classico.nomes[slot.id] || ''}
              onChange={(e) => onAlterarClassico({ nomes: { ...classico.nomes, [slot.id]: e.target.value } })}
            />
          </div>
          <small className="classico-dica">
            Nome da {slot.peca} exibido na telinha. O app original preenche isso com o que o
            leitor de sensores encontrou; aqui você digita.
          </small>

          <div className="classico-linha">
            <label htmlFor="classico-brilho">Brilho</label>
            <div className="classico-brilho">
              {/* O original põe Máx à esquerda: o valor cru do slider é
                  invertido para o traço andar no mesmo sentido de lá. */}
              <input
                id="classico-brilho"
                type="range"
                min={BRILHO_MIN}
                max={BRILHO_MAX}
                value={BRILHO_MAX - classico.brilho}
                onChange={(e) => onAlterarClassico({ brilho: BRILHO_MAX - Number(e.target.value) })}
              />
              <div className="classico-brilho-legenda">
                <span>Máx</span>
                <strong>{classico.brilho}%</strong>
                <span>Mín</span>
              </div>
            </div>
          </div>

          {[
            { chave: 'barraFrente', rotulo: 'Barra de status — frente' },
            { chave: 'barraFundo', rotulo: 'Barra de status — fundo' }
          ].map(({ chave, rotulo }) => {
            const barra = classico[chave];
            const estilo = ESTILOS_BARRA_STATUS.find((e) => e.id === barra.estilo) || ESTILOS_BARRA_STATUS[0];
            return (
              <div className="classico-linha" key={chave}>
                <label htmlFor={`classico-${chave}`}>{rotulo}</label>
                <select
                  id={`classico-${chave}`}
                  className="classico-select"
                  value={barra.estilo}
                  onChange={(e) => alterarBarra(chave, 'estilo', e.target.value)}
                >
                  {ESTILOS_BARRA_STATUS.map((e) => (
                    <option key={e.id} value={e.id}>{e.nome}</option>
                  ))}
                </select>
                <label className={`classico-cor ${estilo.cor ? '' : 'desligada'}`}>
                  <span>Abrir paleta</span>
                  <input
                    type="color"
                    disabled={!estilo.cor}
                    value={barra.cor}
                    aria-label={`Cor da ${rotulo}`}
                    onChange={(e) => alterarBarra(chave, 'cor', e.target.value)}
                  />
                </label>
              </div>
            );
          })}

          <div className="classico-linha">
            <label htmlFor="classico-clima">Clima (texto fixo)</label>
            <input
              id="classico-clima"
              type="text"
              className="classico-input largo"
              maxLength={22}
              placeholder="Ensolarado · SO"
              value={classico.clima}
              onChange={(e) => onAlterarClassico({ clima: e.target.value })}
            />
          </div>
          <small className="classico-dica">
            O app original busca o clima numa API com a cidade travada no arquivo de configuração
            (por isso ele mostra Hong Kong). Aqui o texto é seu — nenhuma chamada externa.
          </small>

          <div className="classico-botoes">
            <button className="classico-btn" onClick={() => onNavegar('gallery')}>
              <Image size={14} /> Configuração de fundo
            </button>
            <button className="classico-btn" onClick={() => onNavegar('videoControls')}>
              <Sliders size={14} /> Configuração normal
            </button>
            <button className="classico-btn" onClick={aoBipar}>
              <Volume2 size={14} /> BIP
            </button>
          </div>
        </div>

        {/* ---- COLUNA 2: a prévia 1:1 da telinha ---- */}
        <div className="classico-previa">
          <div
            className="classico-tela"
            style={{
              width: `${tela.width}px`,
              height: `${tela.height}px`,
              '--cor-frente': corFrente,
              '--cor-fundo': corFundo
            }}
          >
            <div className="classico-tela-fundo">
              {ehMidiaEstatica(config.video) ? (
                <img src={config.video.url} alt="" className="classico-tela-media" />
              ) : (
                <video key={config.video.url} src={config.video.url} autoPlay muted loop playsInline className="classico-tela-media" />
              )}
            </div>

            {/* Brilho: a telinha escurece de verdade, então a prévia escurece junto. */}
            <div className="classico-tela-brilho" style={{ opacity: 1 - classico.brilho / 100 }} />

            {classico.barraFrente.estilo !== 'oculta' && (
              <div className="classico-barra topo">
                <span>{config.video.title}</span>
                <span>{tela.width}×{tela.height}</span>
              </div>
            )}

            <div className="classico-tela-widgets">
              {widgets.map((w) => (
                <div
                  key={w.id}
                  className={`classico-widget tipo-${w.type} ${classico.fundoDeTexto ? 'com-fundo' : ''}`}
                  style={{ left: `${w.x}px`, top: `${w.y}px`, color: w.color }}
                >
                  {w.type === 'clock' && <strong className="classico-valor">{hora}</strong>}

                  {w.type === 'text' && <strong className="classico-nome">{w.text || '--'}</strong>}

                  {w.type === 'value' && (
                    <>
                      <strong className="classico-valor">{formatSensorValue(telemetria[w.field], w.field)}</strong>
                      <span className="classico-rotulo">{w.label}</span>
                      <span
                        className="classico-trilho"
                        style={{ '--preenchido': `${calcPercent(telemetria[w.field], w.field)}%` }}
                      />
                    </>
                  )}
                </div>
              ))}
            </div>

            {classico.barraFundo.estilo !== 'oculta' && (
              <div className="classico-barra rodape">
                <span>TURZX 3.5" IPS</span>
                <span>{executando ? 'TRANSMITINDO' : 'PARADO'}</span>
              </div>
            )}
          </div>

          <p className={`classico-status ${status.tipo}`}>{status.msg}</p>
        </div>

        {/* ---- COLUNA 3: Executar / Parar / Editor ---- */}
        <div className="classico-acoes">
          <button className="classico-btn-grande executar" onClick={aoExecutar} disabled={executando}>
            <Play size={16} /> Executar
          </button>
          <button className="classico-btn-grande parar" onClick={aoParar} disabled={!executando}>
            <Square size={16} /> Parar
          </button>
          <button className="classico-btn-grande" onClick={aoExportar}>
            <Download size={16} /> Exportar pacote
          </button>
          <button className="classico-btn-grande" onClick={() => onNavegar('hudShowcase')}>
            <Palette size={16} /> Editor de temas
          </button>
        </div>
      </div>
    </div>
  );
};
