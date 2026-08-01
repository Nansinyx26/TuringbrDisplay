import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Usb, Zap, CheckCircle2, AlertCircle, RefreshCw, Unplug, Download } from 'lucide-react';
import { TurzxLink } from '../services/TurzxLink';

export const TurzxAutoConnectBar = ({ manifest, autoSync, onToggleAutoSync, onExportPackage }) => {
  const supported = TurzxLink.isSupported();
  const [connected, setConnected] = useState(TurzxLink.isConnected());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(
    supported
      ? { type: 'idle', msg: 'Pronto para conectar a Telinha Turzx 3.5" IPS na porta USB-C.' }
      : { type: 'warn', msg: 'Este navegador não expõe a Web Serial API — use Chrome/Edge ou exporte o pacote.' }
  );

  // guarda o último manifesto enviado para não repetir o mesmo envio
  const lastSentRef = useRef(null);

  useEffect(() => TurzxLink.subscribe(({ connected: isOn, reason }) => {
    setConnected(isOn);
    if (reason === 'device-unplugged') {
      lastSentRef.current = null;
      setStatus({ type: 'warn', msg: 'Telinha desconectada do USB.' });
    } else if (reason === 'device-plugged') {
      setStatus({ type: 'idle', msg: 'Dispositivo USB detectado. Clique em conectar para abrir a porta.' });
    }
  }), []);

  // Porta já autorizada antes reabre sozinha (sem diálogo) depois de um F5.
  useEffect(() => {
    let alive = true;
    TurzxLink.autoConnect().then((ok) => {
      if (!alive || !ok) return;
      setConnected(true);
      setStatus({ type: 'ok', msg: `Telinha reconectada automaticamente (${TurzxLink.activeBaudRate} baud).` });
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const push = useCallback(async (silent) => {
    if (!TurzxLink.isConnected() || !manifest) return;
    try {
      await TurzxLink.send(manifest);
      lastSentRef.current = JSON.stringify(manifest);
      setStatus({
        type: 'ok',
        msg: `⚡ "${manifest.hud.name}" + "${manifest.background.title}" transmitido para a telinha.`
      });
    } catch (err) {
      if (!silent) setStatus({ type: 'error', msg: err.message });
    }
  }, [manifest]);

  // Auto-subir sempre que o tema mudar com a telinha conectada
  useEffect(() => {
    if (!autoSync || !connected || !manifest) return;
    const serialized = JSON.stringify(manifest);
    if (serialized === lastSentRef.current) return;
    push(true);
  }, [autoSync, connected, manifest, push]);

  const handleConnect = async () => {
    setBusy(true);
    try {
      await TurzxLink.connect();
      setConnected(true);
      setStatus({
        type: 'ok',
        msg: `Conectado via USB-C a ${TurzxLink.activeBaudRate} baud. Auto-subir ativo para cada troca de tema.`
      });
    } catch (err) {
      setConnected(false);
      setStatus({ type: err.code === 'CANCELLED' ? 'idle' : 'error', msg: err.message });
    }
    setBusy(false);
  };

  const handleDisconnect = async () => {
    setBusy(true);
    await TurzxLink.disconnect();
    setConnected(false);
    lastSentRef.current = null;
    setStatus({ type: 'idle', msg: 'Porta USB fechada.' });
    setBusy(false);
  };

  const StatusIcon = status.type === 'ok' ? CheckCircle2 : status.type === 'error' || status.type === 'warn' ? AlertCircle : Usb;

  return (
    <div className="turzx-autoconnect-bar">
      <div className="connect-info">
        <div className={`usb-status-dot ${connected ? 'connected' : 'disconnected'}`}></div>
        <StatusIcon size={16} />
        <span className={`connect-status-text status-${status.type}`}>{status.msg}</span>
      </div>

      <div className="connect-controls">
        <label className="auto-sync-toggle" title="Envia o tema automaticamente sempre que você trocar de HUD ou fundo">
          <input type="checkbox" checked={autoSync} onChange={(e) => onToggleAutoSync(e.target.checked)} />
          <span>⚡ Auto-subir ao trocar de tema</span>
        </label>

        <button className="btn-connect-usb" onClick={onExportPackage} title="Baixar manifesto + GIF para copiar manualmente">
          <Download size={14} /> Exportar pacote
        </button>

        {connected ? (
          <>
            <button className="btn-connect-usb is-connected" onClick={() => push(false)} disabled={busy}>
              <Zap size={14} /> Subir agora
            </button>
            <button className="btn-connect-usb" onClick={handleDisconnect} disabled={busy}>
              <Unplug size={14} /> Desconectar
            </button>
          </>
        ) : (
          <button className="btn-connect-usb" onClick={handleConnect} disabled={busy || !supported}>
            {busy ? (
              <>
                <RefreshCw size={14} className="spinner-mini" /> Conectando...
              </>
            ) : (
              <>
                <Zap size={14} /> Conectar Telinha USB
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
