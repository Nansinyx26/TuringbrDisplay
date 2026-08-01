import React, { useState, useRef, useCallback, useEffect } from 'react';
import { ThemeCard } from './ThemeCard';
import { CATEGORIES, MEDIA_FORMATS } from '../services/UserPreferences';
import { MediaFetchService } from '../services/MediaFetchService';
import { Search, Upload, Link as LinkIcon, Film, Plus, RefreshCw, Database, Loader, Key, HardDrive } from 'lucide-react';
import { ThemeStorage } from '../services/ThemeStorage';

export const VideoSelector = ({
  videos,
  currentVideo,
  favorites,
  onApplyVideo,
  onToggleFavorite,
  onAddCustomVideo,
  reducedMotion
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [selectedFormat, setSelectedFormat] = useState('all');
  const [urlInput, setUrlInput] = useState('');
  const [isAddingUrl, setIsAddingUrl] = useState(false);
  const [onlineGifs, setOnlineGifs] = useState([]);
  const [isLoadingOnline, setIsLoadingOnline] = useState(false);
  const [status, setStatus] = useState(null);
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [keyInput, setKeyInput] = useState(MediaFetchService.getApiKey());
  const [hasKey, setHasKey] = useState(MediaFetchService.isConfigured());
  const fileInputRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  const runOnlineQuery = useCallback(async (fn, label) => {
    setIsLoadingOnline(true);
    setStatus({ type: 'loading', msg: `Buscando ${label} no Giphy...` });
    try {
      const results = await fn();
      setOnlineGifs((prev) => {
        const seen = new Set(prev.map((g) => g.id));
        return [...prev, ...results.filter((r) => !seen.has(r.id))];
      });
      setStatus(
        results.length
          ? { type: 'ok', msg: `${results.length} GIFs de "${label}" carregados do Giphy.` }
          : { type: 'warn', msg: `Nenhum resultado para "${label}" no Giphy.` }
      );
    } catch (err) {
      setStatus({
        type: err.code === 'NO_KEY' ? 'warn' : 'error',
        msg: err.code === 'NO_KEY'
          ? 'Busca online desativada — configure uma chave do Giphy para habilitá-la.'
          : err.message
      });
      if (err.code === 'BAD_KEY') setHasKey(false);
    }
    setIsLoadingOnline(false);
  }, []);

  const handleLoadTrending = useCallback(() => {
    runOnlineQuery(() => MediaFetchService.fetchTrending(24), 'em alta');
  }, [runOnlineQuery]);

  // Busca online só dispara quando existe chave configurada
  useEffect(() => {
    if (!hasKey || searchQuery.trim().length < 3) return undefined;
    searchTimeoutRef.current = setTimeout(() => {
      runOnlineQuery(() => MediaFetchService.searchGifs(searchQuery.trim(), 24), searchQuery.trim());
    }, 700);
    return () => clearTimeout(searchTimeoutRef.current);
  }, [searchQuery, hasKey, runOnlineQuery]);

  const handleSaveKey = (e) => {
    e.preventDefault();
    const saved = MediaFetchService.setApiKey(keyInput);
    setHasKey(Boolean(saved));
    setShowKeyForm(false);
    setStatus(
      saved
        ? { type: 'ok', msg: 'Chave do Giphy salva. Busca online habilitada.' }
        : { type: 'warn', msg: 'Chave removida. Usando apenas o pacote local.' }
    );
    if (saved) runOnlineQuery(() => MediaFetchService.fetchTrending(24), 'em alta');
  };

  const allMedia = [...videos, ...onlineGifs];
  const q = searchQuery.trim().toLowerCase();

  const filtered = allMedia.filter((v) => {
    if (q) {
      const haystack = `${v.title} ${v.category} ${v.tags || ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    // Cada cena existe em GIF, MP4 e imagem — o filtro evita ver a mesma arte 3×.
    if (selectedFormat !== 'all' && (v.format || v.type) !== selectedFormat) return false;
    if (selectedCategory === 'Todos') return true;
    if (selectedCategory === 'Favoritos') return favorites.includes(v.id);
    if (selectedCategory === 'Meus Vídeos') return Boolean(v.isCustom);
    return v.category === selectedCategory;
  });

  const seen = new Set();
  const uniqueFiltered = filtered.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });

  const registerMedia = (item) => {
    onAddCustomVideo(item);
    onApplyVideo(item);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isGif = lower.endsWith('.gif');
    const fileType = isGif ? 'gif' : lower.endsWith('.webm') ? 'webm' : 'mp4';
    const videoId = `custom-${Date.now()}`;

    await ThemeStorage.saveVideoBlob(videoId, file);
    const blobUrl = URL.createObjectURL(file);

    registerMedia({
      id: videoId,
      title: file.name.replace(/\.[^/.]+$/, ''),
      category: 'Meus Vídeos',
      url: blobUrl,
      previewUrl: blobUrl,
      type: fileType,
      isGif,
      isCustom: true,
      resolution: 'Arquivo local'
    });
    e.target.value = '';
  };

  const handleAddUrl = (e) => {
    e.preventDefault();
    const url = urlInput.trim();
    if (!url) return;

    const lower = url.toLowerCase();
    const isGif = lower.includes('.gif');
    registerMedia({
      id: `url-${Date.now()}`,
      title: isGif ? 'GIF da Web' : 'Vídeo da Web',
      category: 'Meus Vídeos',
      url,
      previewUrl: url,
      type: isGif ? 'gif' : lower.includes('.webm') ? 'webm' : 'mp4',
      isGif,
      isCustom: true,
      resolution: 'Externo'
    });
    setUrlInput('');
    setIsAddingUrl(false);
  };

  return (
    <div className="video-selector-container">
      {/* Status do banco de mídia */}
      <div className="online-db-status-bar">
        <div className="db-status-info">
          <HardDrive size={14} />
          <span className={status ? `db-msg ${status.type}` : 'db-msg'}>
            {status?.msg || `Pacote nativo Turzx carregado — ${videos.length} fundos 480×320 prontos, sem internet.`}
          </span>
          {isLoadingOnline && <Loader size={14} className="spin-icon" />}
        </div>
        <div className="db-actions">
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => setShowKeyForm((s) => !s)}
            title="A busca online exige uma chave gratuita do Giphy"
          >
            <Key size={13} /> {hasKey ? 'Trocar chave Giphy' : 'Ativar busca online'}
          </button>
          {hasKey && (
            <button className="btn btn-sm btn-secondary" onClick={handleLoadTrending} disabled={isLoadingOnline}>
              <RefreshCw size={13} /> Trending
            </button>
          )}
          <span className="db-counter">
            <Database size={13} /> {videos.length} locais
            {onlineGifs.length > 0 && ` + ${onlineGifs.length} online`}
          </span>
        </div>
      </div>

      {showKeyForm && (
        <form onSubmit={handleSaveKey} className="url-input-card">
          <input
            type="text"
            placeholder="Cole sua chave da API do Giphy (grátis em developers.giphy.com) — deixe vazio para remover"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            <Plus size={16} /> Salvar chave
          </button>
        </form>
      )}

      <div className="gallery-top-bar">
        <div className="search-box">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder={hasKey ? 'Pesquisar no pacote local e no Giphy...' : 'Pesquisar no pacote local...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="action-buttons-group">
          <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} /> Upload (MP4/WebM/GIF)
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="video/mp4,video/webm,image/gif"
            style={{ display: 'none' }}
          />

          <button className="btn btn-secondary" onClick={() => setIsAddingUrl((s) => !s)}>
            <LinkIcon size={16} /> URL de Vídeo/GIF
          </button>
        </div>
      </div>

      {isAddingUrl && (
        <form onSubmit={handleAddUrl} className="url-input-card">
          <input
            type="url"
            placeholder="Cole o link direto do vídeo ou GIF (ex: https://.../animacao.gif ou .mp4)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary">
            <Plus size={16} /> Adicionar
          </button>
        </form>
      )}

      <div className="category-tabs">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`category-tab ${selectedCategory === cat ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="category-tabs format-tabs">
        {MEDIA_FORMATS.map((fmt) => (
          <button
            key={fmt.id}
            className={`category-tab mini ${selectedFormat === fmt.id ? 'active' : ''}`}
            onClick={() => setSelectedFormat(fmt.id)}
          >
            {fmt.label}
          </button>
        ))}
        <span className="format-count">{uniqueFiltered.length} fundos</span>
      </div>

      {isLoadingOnline && (
        <div className="loading-bar">
          <div className="loading-bar-inner"></div>
        </div>
      )}

      <div className="video-grid">
        {uniqueFiltered.length > 0 ? (
          uniqueFiltered.map((item) => (
            <ThemeCard
              key={item.id}
              item={item}
              isActive={currentVideo?.id === item.id}
              isFavorite={favorites.includes(item.id)}
              onApply={onApplyVideo}
              onToggleFavorite={onToggleFavorite}
              reducedMotion={reducedMotion}
            />
          ))
        ) : (
          <div className="empty-gallery-state">
            <Film size={40} />
            <p>Nenhum vídeo ou GIF encontrado nesta categoria.</p>
          </div>
        )}
      </div>
    </div>
  );
};
