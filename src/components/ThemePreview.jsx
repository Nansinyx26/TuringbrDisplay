import React from 'react';
import { Download, Upload, Share2, Moon, Sun, Check } from 'lucide-react';
import { ThemeStorage } from '../services/ThemeStorage';
import { TEMAS_DO_SITE, normalizarTema } from '../themes/themeManager';

const ROTULOS = {
  black: { nome: 'Black', descricao: 'Preto real — o padrão do site.', Icone: Moon },
  light: { nome: 'Claro', descricao: 'Fundo claro para ambiente iluminado.', Icone: Sun }
};

// Antes daqui saíam 6 seletores de cor que repintavam o site inteiro. O site
// agora tem dois temas e só dois, então o que resta é escolher entre eles —
// e as ações de arquivo, que nunca tiveram a ver com cor.
export const ThemePreview = ({ currentTheme, onToggleTheme, onImportTheme, fullConfig }) => {
  const temaAtivo = normalizarTema(currentTheme);

  const handleExport = () => {
    ThemeStorage.exportConfigAsJSON(fullConfig);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const config = await ThemeStorage.importConfigFromJSON(file);
        onImportTheme(config);
      } catch (err) {
        alert('Erro ao importar arquivo JSON: ' + err.message);
      }
    }
  };

  const handleShare = () => {
    const shareData = {
      title: 'Meu Tema Personalizado',
      text: 'Confira meu tema personalizado no Video Dashboard!',
      url: window.location.href
    };
    if (navigator.share) {
      navigator.share(shareData).catch(console.warn);
    } else {
      navigator.clipboard.writeText(JSON.stringify(fullConfig, null, 2));
      alert('Configuração do tema copiada para a área de transferência!');
    }
  };

  return (
    <div className="theme-studio-container">
      <div className="section-header">
        <Moon size={18} className="icon-accent" />
        <h3>Tema do Site</h3>
      </div>

      <div className="site-theme-choices">
        {TEMAS_DO_SITE.map((id) => {
          const { nome, descricao, Icone } = ROTULOS[id];
          const ativo = temaAtivo === id;
          return (
            <button
              key={id}
              type="button"
              className={`site-theme-option ${ativo ? 'active' : ''}`}
              aria-pressed={ativo}
              // Só faz sentido clicar no que não está ativo: são dois estados.
              onClick={() => { if (!ativo) onToggleTheme(); }}
            >
              <span className={`site-theme-swatch swatch-${id}`}>
                <Icone size={18} />
              </span>
              <span className="site-theme-text">
                <strong>{nome}</strong>
                <small>{descricao}</small>
              </span>
              {ativo && <Check size={16} className="site-theme-check" />}
            </button>
          );
        })}
      </div>

      <div className="theme-actions-row">
        <button className="btn btn-secondary" onClick={handleExport}>
          <Download size={16} /> Exportar Tema (JSON)
        </button>

        <label className="btn btn-secondary cursor-pointer">
          <Upload size={16} /> Importar Tema
          <input
            type="file"
            accept=".json"
            onChange={handleImportFile}
            style={{ display: 'none' }}
          />
        </label>

        <button className="btn btn-secondary" onClick={handleShare}>
          <Share2 size={16} /> Compartilhar
        </button>
      </div>
    </div>
  );
};
