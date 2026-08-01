import React, { useEffect, useState } from 'react';
import { MessageSquare, Send, Trash2, Pencil, CornerDownRight, Flag } from 'lucide-react';
import { SocialApi } from '../services/api/social';
import { useAuth } from '../context/AuthContext';

function quando(data) {
  const minutos = Math.floor((Date.now() - new Date(data).getTime()) / 60000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  if (minutos < 1440) return `há ${Math.floor(minutos / 60)} h`;
  return new Date(data).toLocaleDateString('pt-BR');
}

const Comentario = ({ comentario, temaId, aoMudar, aoExigirLogin, ehResposta = false }) => {
  const { usuario, estaLogado } = useAuth();
  const [respondendo, setRespondendo] = useState(false);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');

  const meu = usuario && comentario.autor?.id === usuario.id;

  const responder = async (e) => {
    e.preventDefault();
    if (!texto.trim()) return;
    await SocialApi.comentar(temaId, texto, comentario.id);
    setTexto('');
    setRespondendo(false);
    aoMudar();
  };

  const salvarEdicao = async (e) => {
    e.preventDefault();
    await SocialApi.editarComentario(comentario.id, texto);
    setEditando(false);
    aoMudar();
  };

  const remover = async () => {
    if (!window.confirm('Remover este comentário?')) return;
    await SocialApi.removerComentario(comentario.id);
    aoMudar();
  };

  const denunciar = async () => {
    if (!estaLogado) return aoExigirLogin?.();
    const motivo = window.prompt('Motivo (spam, conteudo_improprio, plagio, direitos_autorais, outro):', 'spam');
    if (!motivo) return undefined;
    try {
      await SocialApi.denunciar('comment', comentario.id, motivo, '');
      window.alert('Denúncia registrada. Nossa moderação vai analisar.');
    } catch (e) {
      window.alert(e.mensagem ?? 'Não foi possível enviar a denúncia.');
    }
    return undefined;
  };

  return (
    <div className={`comentario ${ehResposta ? 'resposta' : ''} ${comentario.removido ? 'removido' : ''}`}>
      <div className="comentario-cabecalho">
        {comentario.autor?.avatarUrl ? (
          <img className="comentario-avatar" src={comentario.autor.avatarUrl} alt="" />
        ) : (
          <div className="comentario-avatar vazio">{(comentario.autor?.nome ?? '?')[0]}</div>
        )}
        <strong>{comentario.autor?.nome ?? 'Conta removida'}</strong>
        {comentario.autor?.handle && <span className="comentario-handle">@{comentario.autor.handle}</span>}
        <span className="comentario-quando">
          {quando(comentario.criadoEm)}
          {comentario.editado && ' · editado'}
        </span>
      </div>

      {editando ? (
        <form className="comentario-form" onSubmit={salvarEdicao}>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} rows={2} />
          <div className="comentario-acoes">
            <button type="submit" className="btn btn-primary btn-sm">Salvar</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <p className="comentario-corpo">{comentario.corpo}</p>
      )}

      {!comentario.removido && !editando && (
        <div className="comentario-acoes">
          {!ehResposta && (
            <button className="btn-link" onClick={() => { setRespondendo(!respondendo); setTexto(''); }}>
              <CornerDownRight size={13} /> Responder
            </button>
          )}
          {meu && (
            <>
              <button className="btn-link" onClick={() => { setEditando(true); setTexto(comentario.corpo); }}>
                <Pencil size={13} /> Editar
              </button>
              <button className="btn-link perigo" onClick={remover}>
                <Trash2 size={13} /> Apagar
              </button>
            </>
          )}
          {!meu && (
            <button className="btn-link" onClick={denunciar} title="Denunciar">
              <Flag size={13} /> Denunciar
            </button>
          )}
        </div>
      )}

      {respondendo && (
        <form className="comentario-form" onSubmit={responder}>
          <textarea
            value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder={`Respondendo ${comentario.autor?.nome ?? ''}…`}
            maxLength={1000} rows={2} autoFocus
          />
          <button type="submit" className="btn btn-primary btn-sm"><Send size={13} /> Enviar</button>
        </form>
      )}

      {comentario.respostas?.length > 0 && (
        <div className="comentario-respostas">
          {comentario.respostas.map((r) => (
            <Comentario
              key={r.id} comentario={r} temaId={temaId} aoMudar={aoMudar}
              aoExigirLogin={aoExigirLogin} ehResposta
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const CommentList = ({ temaId, aoExigirLogin }) => {
  const { estaLogado } = useAuth();
  const [comentarios, setComentarios] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState(null);

  const carregar = React.useCallback(async () => {
    setCarregando(true);
    try {
      const { dados } = await SocialApi.comentarios(temaId);
      setComentarios(dados);
    } catch (e) {
      setErro(e.mensagem ?? 'Não foi possível carregar os comentários.');
    } finally {
      setCarregando(false);
    }
  }, [temaId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!estaLogado) return aoExigirLogin?.();
    if (!texto.trim()) return undefined;

    setErro(null);
    try {
      await SocialApi.comentar(temaId, texto);
      setTexto('');
      carregar();
    } catch (erroApi) {
      setErro(erroApi.mensagem ?? 'Não foi possível comentar.');
    }
    return undefined;
  };

  return (
    <section className="comentarios-secao">
      <div className="section-header">
        <MessageSquare size={16} className="icon-accent" />
        <h3>Comentários ({comentarios.length})</h3>
      </div>

      <form className="comentario-form principal" onSubmit={enviar}>
        <textarea
          value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder={estaLogado ? 'Escreva um comentário…' : 'Entre para comentar'}
          maxLength={1000} rows={3} disabled={!estaLogado}
        />
        <button type="submit" className="btn btn-primary" disabled={!texto.trim()}>
          <Send size={15} /> Comentar
        </button>
      </form>

      {erro && <div className="feed-erro">{erro}</div>}

      {carregando ? (
        <p className="feed-vazio">Carregando comentários…</p>
      ) : comentarios.length === 0 ? (
        <p className="feed-vazio">Nenhum comentário ainda. Seja a primeira pessoa.</p>
      ) : (
        comentarios.map((c) => (
          <Comentario
            key={c.id} comentario={c} temaId={temaId}
            aoMudar={carregar} aoExigirLogin={aoExigirLogin}
          />
        ))
      )}
    </section>
  );
};
