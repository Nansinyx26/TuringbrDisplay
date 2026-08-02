import React, { useState } from 'react';
import { Usb, Cpu, Download, Check, Copy, Zap, ShieldCheck, HelpCircle } from 'lucide-react';
import { TurzxLink } from '../services/TurzxLink';

export const TurzxGuidePanel = ({ manifest, onExportPackage }) => {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [usbStatus, setUsbStatus] = useState(TurzxLink.isConnected() ? 'connected' : 'disconnected');
  const [toastMsg, setToastMsg] = useState(null);

  const commandText = 'node agent/index.js';

  const handleCopyCommand = () => {
    navigator.clipboard.writeText(commandText);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2500);
  };

  const handleWebSerialConnect = async () => {
    try {
      await TurzxLink.connect();
      setUsbStatus('connected');
      setToastMsg('⚡ Telinha Turzx conectada com sucesso via Web Serial!');
      setTimeout(() => setToastMsg(null), 3500);
    } catch (err) {
      if (err.code !== 'CANCELLED') {
        setToastMsg(`Aviso: ${err.message}`);
        setTimeout(() => setToastMsg(null), 4000);
      }
    }
  };

  return (
    <div className="turzx-guide-container">
      {toastMsg && (
        <div className="upload-toast success">
          <Zap size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="section-title">
        <div className="flex-title">
          <HelpCircle size={22} className="icon-accent" />
          <h2>Guia de Conexão & Transmissão — Telinha Turzx 3.5" IPS</h2>
        </div>
        <p>Escolha o método ideal para conectar seu computador à telinha hardware (480×320 IPS / USB-C).</p>
      </div>

      {/* BANNER DO TEMA SELECIONADO NA PRÉVIA */}
      {manifest && (
        <div className="active-theme-transmitting-card">
          <div className="active-theme-transmitting-info">
            <span className="badge-pill success">✓ Tema Selecionado na Telinha</span>
            <h3>
              Fundo: <strong>{manifest.background.title || manifest.background.file || 'Tema Nativo'}</strong>
            </h3>
            <div className="active-theme-transmitting-meta">
              <span>Modelo HUD: <strong>{(manifest.hud.style || 'cyber').toUpperCase()}</strong></span>
              <span>Resolução: <strong>{manifest.device.resolution} IPS</strong></span>
              <span>
                Montagem: <strong>
                  {manifest.device.orientation === 'portrait' ? 'de pé' : 'deitada'} · {manifest.device.rotation ?? 0}°
                </strong>
              </span>
              <span>Campos Ativos: <strong>{(manifest.telemetry.fields || []).join(', ')}</strong></span>
            </div>
          </div>
          <div className="active-theme-transmitting-status">
            <span className="status-pill success">Pronto para Transmitir</span>
          </div>
        </div>
      )}

      <div className="guide-cards-grid">
        {/* FORMA 1: WEB SERIAL */}
        <div className="guide-card primary-border">
          <div className="guide-card-header">
            <span className="guide-step-badge">Forma 1</span>
            <div className="guide-title-box">
              <Usb size={20} className="icon-accent" />
              <h3>Conexão Direta Web Serial (Chrome / Edge)</h3>
            </div>
            <span className={`status-pill ${usbStatus === 'connected' ? 'success' : 'warning'}`}>
              {usbStatus === 'connected' ? '🔌 Conectado' : '⚪ Aguardando Conexão'}
            </span>
          </div>

          <p className="guide-desc">
            Transmita fundos e o HUD direto do navegador para a telinha sem instalar nenhum programa adicional.
          </p>

          <ol className="guide-steps-list">
            <li>Conecte o cabo USB-C da telinha na porta do computador.</li>
            <li>No navegador Chrome ou Edge, clique no botão abaixo.</li>
            <li>Selecione a porta <strong>USB Serial Device / Turzx</strong> na janela do navegador.</li>
          </ol>

          <div className="guide-card-footer">
            <button className="btn btn-primary" onClick={handleWebSerialConnect}>
              <Zap size={16} /> ⚡ Conectar Telinha USB-C
            </button>
          </div>
        </div>

        {/* FORMA 2: AGENTE LOCAL AUTOMÁTICO */}
        <div className="guide-card accent-border">
          <div className="guide-card-header">
            <span className="guide-step-badge popular">Forma 2 · Recomendada</span>
            <div className="guide-title-box">
              <Cpu size={20} className="icon-accent" />
              <h3>Agente Automático de Telemetria Real (`agent/`)</h3>
            </div>
            <span className="status-pill info">🟢 100% Sensores Reais (PC Host)</span>
          </div>

          <p className="guide-desc">
            Lê os sensores de temperatura de CPU, GPU, uso de RAM, FAN e <strong>FPS real</strong> direto do Windows e liga junto com o PC.
          </p>

          <ol className="guide-steps-list">
            <li>Abra o terminal na pasta do projeto.</li>
            <li>Execute o comando do agente local:</li>
          </ol>

          <div className="code-snippet-box">
            <code>{commandText}</code>
            <button className="btn-copy-code" onClick={handleCopyCommand} title="Copiar Comando">
              {copiedCmd ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>

          <p className="snippet-note">
            <ShieldCheck size={13} /> Detecta a telinha USB automaticamente ao ligar o PC (Auto-Start).
          </p>
        </div>

        {/* FORMA 3: EXPORTAR PACOTE PARA APP TURZX */}
        <div className="guide-card default-border">
          <div className="guide-card-header">
            <span className="guide-step-badge">Forma 3</span>
            <div className="guide-title-box">
              <Download size={20} className="icon-accent" />
              <h3>Exportar Pacote para o App Oficial da Turzx</h3>
            </div>
            <span className="status-pill neutral">📁 Suporte Turing Smart Screen</span>
          </div>

          <p className="guide-desc">
            Baixe o pacote completo com o arquivo <code>.json</code> e o GIF animado 480×320 pronto para carregar no app oficial.
          </p>

          <ol className="guide-steps-list">
            <li>Clique no botão abaixo para baixar o tema atual.</li>
            <li>Abra o software oficial da Turzx (<em>Turing Smart Screen</em>).</li>
            <li>Clique em <strong>Carregar Tema (.json)</strong> e selecione o arquivo baixado.</li>
          </ol>

          <div className="guide-card-footer">
            <button className="btn btn-secondary" onClick={onExportPackage}>
              <Download size={16} /> 📁 Exportar Tema Atual (.json + GIF)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
