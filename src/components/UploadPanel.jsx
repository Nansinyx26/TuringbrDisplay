import React, { useState, useRef, useCallback } from 'react';
import { Upload, Film, Image as ImageIcon, Link as LinkIcon, Plus, X, CheckCircle2, FileVideo, Trash2, Send, Download } from 'lucide-react';
import { ThemeStorage } from '../services/ThemeStorage';
import { TurzxLink } from '../services/TurzxLink';

export const UploadPanel = ({ onApplyVideo, onAddCustomVideo }) => {
  const [dragActive, setDragActive] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadStatus, setUploadStatus] = useState(null);
  const fileInputRef = useRef(null);

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const processFile = useCallback(async (file) => {
    const name = file.name.toLowerCase();
    const isGif = name.endsWith('.gif');
    const isWebM = name.endsWith('.webm');
    const videoId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    await ThemeStorage.saveVideoBlob(videoId, file);
    const blobUrl = URL.createObjectURL(file);

    const customItem = {
      id: videoId,
      title: file.name.replace(/\.[^/.]+$/, ''),
      category: 'Meus Vídeos',
      url: blobUrl,
      previewUrl: blobUrl,
      type: isGif ? 'gif' : isWebM ? 'webm' : 'mp4',
      isGif,
      isCustom: true,
      fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      resolution: 'Arquivo local'
    };

    setUploadedFiles(prev => [customItem, ...prev]);
    onAddCustomVideo(customItem);

    return customItem;
  }, [onAddCustomVideo]);

  const handleDrop = useCallback(async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const files = [...(e.dataTransfer?.files || [])];
    const validFiles = files.filter(f =>
      f.type.startsWith('video/') || f.type === 'image/gif'
    );

    if (validFiles.length === 0) {
      setUploadStatus({ type: 'error', msg: 'Formato não suportado. Use MP4, WebM ou GIF.' });
      setTimeout(() => setUploadStatus(null), 3000);
      return;
    }

    setUploadStatus({ type: 'loading', msg: `Processando ${validFiles.length} arquivo(s)...` });

    for (const file of validFiles) {
      await processFile(file);
    }

    setUploadStatus({ type: 'success', msg: `${validFiles.length} arquivo(s) enviado(s) com sucesso!` });
    setTimeout(() => setUploadStatus(null), 3000);
  }, [processFile]);

  const handleFileInput = async (e) => {
    const files = [...(e.target.files || [])];
    if (files.length === 0) return;

    setUploadStatus({ type: 'loading', msg: `Processando ${files.length} arquivo(s)...` });

    for (const file of files) {
      await processFile(file);
    }

    setUploadStatus({ type: 'success', msg: `${files.length} arquivo(s) enviado(s) com sucesso!` });
    setTimeout(() => setUploadStatus(null), 3000);
    e.target.value = '';
  };

  const handleUrlSubmit = (e) => {
    e.preventDefault();
    if (!urlInput.trim()) return;

    const isGif = urlInput.toLowerCase().includes('.gif');
    const isWebM = urlInput.toLowerCase().includes('.webm');
    const videoId = `url-${Date.now()}`;

    const customItem = {
      id: videoId,
      title: isGif ? 'GIF da Web' : 'Vídeo da Web',
      category: isGif ? 'GIFs Animados' : 'Meus Vídeos',
      url: urlInput.trim(),
      previewUrl: urlInput.trim(),
      type: isGif ? 'gif' : isWebM ? 'webm' : 'mp4',
      isGif: isGif,
      isCustom: true,
      resolution: 'Turzx 3.5 IPS'
    };

    setUploadedFiles(prev => [customItem, ...prev]);
    onAddCustomVideo(customItem);
    setUrlInput('');
    setUploadStatus({ type: 'success', msg: 'Vídeo/GIF adicionado pela URL!' });
    setTimeout(() => setUploadStatus(null), 3000);
  };

  // Aplica o fundo. Se a telinha estiver conectada na aba Modo Telinha, o
  // auto-subir de lá transmite a mudança; senão fica valendo na prévia local.
  const handleSendToTurzxScreen = (item) => {
    onApplyVideo(item);
    setUploadStatus({
      type: 'success',
      msg: TurzxLink.isConnected()
        ? `⚡ "${item.title}" enviado para a Telinha Turzx 3.5" IPS.`
        : `"${item.title}" aplicado. Conecte a telinha no Modo Telinha para transmitir.`
    });
    setTimeout(() => setUploadStatus(null), 4000);
  };

  const handleExportTurzxPackage = (item) => {
    const manifest = TurzxLink.buildManifest({
      media: item,
      hudStyle: 'cyber',
      hudLayout: { clock: true, network: true, cpu: true, gpu: true, core: true, ram: true, fan: true, bgtag: true }
    });
    const slug = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    ThemeStorage.downloadJSON(manifest, `turzx-3.5-theme-${slug}.json`);
  };

  const handleRemove = (id) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== id));
  };

  return (
    <div className="upload-panel-container">
      {/* Toast Feedback */}
      {uploadStatus && (
        <div className={`upload-toast ${uploadStatus.type}`}>
          {uploadStatus.type === 'success' && <CheckCircle2 size={16} />}
          {uploadStatus.type === 'error' && <X size={16} />}
          {uploadStatus.type === 'loading' && <div className="spinner-mini"></div>}
          <span>{uploadStatus.msg}</span>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        className={`dropzone ${dragActive ? 'active' : ''}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <div className="dropzone-content">
          <div className="dropzone-icon">
            <Upload size={36} />
          </div>
          <h3>{dragActive ? 'Solte o arquivo aqui!' : 'Arraste e solte seus vídeos/GIFs para carregar na telinha'}</h3>
          <p>ou clique para selecionar do computador</p>
          <div className="format-tags">
            <span className="format-tag"><FileVideo size={12} /> MP4</span>
            <span className="format-tag"><FileVideo size={12} /> WebM</span>
            <span className="format-tag"><ImageIcon size={12} /> GIF</span>
          </div>
          <p className="dropzone-hint">Otimizado para aplicativo Turzx & Tela Hardware 3.5" IPS (480×320 / 320×480)</p>
        </div>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInput}
          accept="video/mp4,video/webm,image/gif"
          multiple
          style={{ display: 'none' }}
        />
      </div>

      {/* URL Input Section */}
      <div className="url-upload-section">
        <div className="section-header">
          <LinkIcon size={16} className="icon-accent" />
          <h3>Adicionar por URL Direta</h3>
        </div>
        <form onSubmit={handleUrlSubmit} className="url-input-card">
          <input
            type="url"
            placeholder="Cole o link direto do vídeo ou GIF (ex: https://.../fundo.mp4 ou .gif)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary">
            <Plus size={16} /> Adicionar
          </button>
        </form>
      </div>

      {/* Uploaded Files Library */}
      {uploadedFiles.length > 0 && (
        <div className="uploaded-library">
          <div className="section-header">
            <Film size={16} className="icon-accent" />
            <h3>Meus Uploads ({uploadedFiles.length})</h3>
          </div>

          <div className="uploaded-grid">
            {uploadedFiles.map((item) => (
              <div key={item.id} className="uploaded-item-card">
                <div className="uploaded-preview">
                  {item.isGif || item.type === 'gif' ? (
                    <img src={item.previewUrl} alt={item.title} />
                  ) : (
                    <video src={item.previewUrl} muted loop playsInline autoPlay />
                  )}
                  <span className="uploaded-type-tag">{item.type?.toUpperCase()}</span>
                </div>

                <div className="uploaded-info">
                  <h4>{item.title}</h4>
                  <span className="uploaded-meta">
                    {item.fileSize && <span>{item.fileSize}</span>}
                    {item.resolution && <span> · {item.resolution}</span>}
                  </span>
                </div>

                <div className="uploaded-actions-row">
                  <button className="btn btn-primary btn-sm" onClick={() => handleSendToTurzxScreen(item)}>
                    <Send size={13} /> Subir para Telinha
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => handleExportTurzxPackage(item)} title="Baixar manifesto do tema Turzx">
                    <Download size={13} /> Exportar Tema
                  </button>
                  <button className="btn-icon-danger" onClick={() => handleRemove(item.id)} title="Remover">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
