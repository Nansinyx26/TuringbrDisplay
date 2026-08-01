import React, { useState } from 'react';
import { Search, Flame, Clock, Download, Heart, RefreshCw, Loader, WifiOff } from 'lucide-react';
import { useFeed } from '../hooks/useFeed';
import { useAuth } from '../context/AuthContext';
import { ReactionBar } from '../components/ReactionBar';
import { THEME_CATEGORIES, HUD_MODELS } from '../services/UserPreferences';

const ORDENACOES = [
  { id: 'hot', rotulo: 'Em alta', icone: Flame },
  { id: 'recentes', rotulo: 'Recentes', icone: Clock },
  { id: 'downloads', rotulo: 'Mais baixados', icone: Download },
  { id: 'populares', rotulo: 'Mais curtidos', icone: Heart }
];

// A prévia do card é a capa 480×320 servida pelo CDN. Para tema de cena nativa
// não há upload nenhum: o GIF já mora em /public, então usamos o local.
function urlDaPreviaLocal(sceneId) {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}images/${sceneId}.jpg`;
}

const CardDeTema = ({ tema, aoAbrir, aoAtualizar, aoExigirLogin }) => {
  const previa = tema.capa?.url480 ?? (tema.fundo?.sceneId ? urlDaPreviaLocal(tema.fundo.sceneId) : null);

  return (
    <article className="feed-card glass-card">
      <button className="feed-card-previa" onClick={() => aoAbrir(tema)} title={tema.titulo}>
        {previa ? (
          <img src={previa} alt="" loading="lazy" width={480} height={320} />
        ) : (
          <div className="feed-card-sem-previa" style={{ background: tema.cores?.background }} />
        )}
        <span className="feed-card-resolucao">{tema.resolucao}</span>
        {tema.oficial && <span className="feed-card-oficial">Oficial</span>}
      </button>

      <div className="feed-card-corpo">
        <button className="feed-card-titulo" onClick={() => aoAbrir(tema)}>{tema.titulo}</button>

        <div className="feed-card-meta">
          <span className="theme-badge">{tema.categoria}</span>
          {tema.hudStyle && <span className="theme-badge">HUD {tema.hudStyle}</span>}
        </div>

        <div className="feed-card-cores">
          {['primary', 'secondary', 'background', 'card'].map((chave) => (
            <span key={chave} className="swatch" style={{ background: tema.cores?.[chave] }} />
          ))}
        </div>

        <div className="feed-card-autor">
          por <strong>@{tema.autor?.handle ?? 'anônimo'}</strong>
          <span className="feed-card-numeros">
            ↓ {tema.metrics?.downloads ?? 0} · 👁 {tema.metrics?.visualizacoes ?? 0}
          </span>
        </div>

        <ReactionBar tema={tema} aoAtualizar={aoAtualizar} aoExigirLogin={aoExigirLogin} />
      </div>
    </article>
  );
};

export const FeedPage = ({ aoAbrirTema, aoExigirLogin }) => {
  const { comunidadeDisponivel } = useAuth();
  const [filtros, setFiltros] = useState({ ordenar: 'hot', limite: 20 });
  const [buscaDigitada, setBuscaDigitada] = useState('');

  const feed = useFeed(filtros);

  if (!comunidadeDisponivel) {
    return (
      <div className="feed-offline glass-card">
        <WifiOff size={28} className="icon-accent" />
        <h3>Comunidade indisponível</h3>
        <p>
          O painel está rodando em modo offline. Tudo o que você monta continua salvo neste
          navegador — só a parte de comunidade precisa de uma API configurada.
        </p>
        <code>VITE_API_URL=https://sua-api.exemplo/api/v1</code>
      </div>
    );
  }

  const aplicar = (patch) => setFiltros((atuais) => ({ ...atuais, ...patch }));

  const buscar = (e) => {
    e.preventDefault();
    aplicar({ busca: buscaDigitada.trim() || undefined });
  };

  return (
    <div className="feed-pagina">
      <div className="feed-controles">
        <form className="feed-busca" onSubmit={buscar}>
          <Search size={15} />
          <input
            type="search" value={buscaDigitada} onChange={(e) => setBuscaDigitada(e.target.value)}
            placeholder="Buscar tema por nome, descrição ou tag…" maxLength={80}
          />
          <button type="submit" className="btn btn-secondary btn-sm">Buscar</button>
        </form>

        <div className="feed-ordenacoes">
          {ORDENACOES.map(({ id, rotulo, icone: Icone }) => (
            <button
              key={id}
              className={`category-tab ${filtros.ordenar === id ? 'active' : ''}`}
              onClick={() => aplicar({ ordenar: id })}
              disabled={Boolean(filtros.busca)}
              title={filtros.busca ? 'A busca ordena por relevância' : rotulo}
            >
              <Icone size={13} /> {rotulo}
            </button>
          ))}
        </div>

        <div className="feed-filtros">
          <select
            value={filtros.categoria ?? ''}
            onChange={(e) => aplicar({ categoria: e.target.value || undefined })}
          >
            <option value="">Todas as categorias</option>
            {THEME_CATEGORIES.filter((c) => c !== 'Todos').map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={filtros.hudStyle ?? ''}
            onChange={(e) => aplicar({ hudStyle: e.target.value || undefined })}
          >
            <option value="">Qualquer HUD</option>
            {HUD_MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>

          {(filtros.categoria || filtros.hudStyle || filtros.busca) && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => { setBuscaDigitada(''); setFiltros({ ordenar: 'hot', limite: 20 }); }}
            >
              Limpar filtros
            </button>
          )}

          <button className="btn btn-secondary btn-sm" onClick={feed.recarregar} title="Recarregar">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* O free tier do Render dorme depois de 15 min: sem este aviso a tela
          parece travada durante o cold start. */}
      {feed.acordando && (
        <div className="feed-acordando">
          <Loader size={15} className="girando" /> Acordando o servidor… a primeira visita pode
          levar até um minuto.
        </div>
      )}

      {feed.erro && (
        <div className="feed-erro">
          <strong>{feed.erro.mensagem}</strong>
          <button className="btn btn-secondary btn-sm" onClick={feed.recarregar}>Tentar de novo</button>
        </div>
      )}

      {feed.carregando ? (
        <div className="feed-grid">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="feed-card esqueleto" />)}
        </div>
      ) : feed.vazio ? (
        <div className="feed-vazio glass-card">
          <h3>Nada por aqui ainda</h3>
          <p>
            {filtros.busca || filtros.categoria || filtros.hudStyle
              ? 'Nenhum tema bateu com esses filtros. Tente afrouxar a busca.'
              : 'Seja a primeira pessoa a publicar um tema na comunidade.'}
          </p>
        </div>
      ) : (
        <>
          <div className="feed-grid">
            {feed.itens.map((tema) => (
              <CardDeTema
                key={tema.id} tema={tema} aoAbrir={aoAbrirTema}
                aoAtualizar={feed.atualizarItem} aoExigirLogin={aoExigirLogin}
              />
            ))}
          </div>

          {feed.temMais && (
            <div className="feed-mais">
              <button className="btn btn-secondary" onClick={feed.carregarMais} disabled={feed.carregandoMais}>
                {feed.carregandoMais ? 'Carregando…' : 'Carregar mais temas'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
