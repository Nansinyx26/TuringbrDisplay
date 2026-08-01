import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Bell, Download, FileJson, Trash2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UsuariosApi, AuthApi } from '../services/api/auth';
import { SocialApi } from '../services/api/social';
import { TemasApi } from '../services/api/themes';
import { ThemeStorage } from '../services/ThemeStorage';

const ABAS = [
  { id: 'temas', rotulo: 'Meus temas' },
  { id: 'rascunhos', rotulo: 'Rascunhos' },
  { id: 'favoritos', rotulo: 'Favoritos' },
  { id: 'notificacoes', rotulo: 'Notificações' },
  { id: 'conta', rotulo: 'Conta' }
];

export const ProfilePage = ({ aoAbrirTema, aoExigirLogin }) => {
  const { usuario, estaLogado, sair, comunidadeDisponivel } = useAuth();
  const [aba, setAba] = useState('temas');
  const [dados, setDados] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState(null);

  const carregar = useCallback(async () => {
    if (!estaLogado) return;
    setCarregando(true);
    try {
      if (aba === 'temas') setDados(await UsuariosApi.meusTemas('publicado'));
      else if (aba === 'rascunhos') setDados(await UsuariosApi.meusTemas('rascunho'));
      else if (aba === 'favoritos') setDados(await UsuariosApi.meusFavoritos());
      else if (aba === 'notificacoes') setDados(await SocialApi.notificacoes());
      else setDados([]);
    } catch (e) {
      setAviso(e.mensagem ?? 'Não foi possível carregar.');
    } finally {
      setCarregando(false);
    }
  }, [aba, estaLogado]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (!comunidadeDisponivel) {
    return (
      <div className="feed-offline glass-card">
        <h3>Perfil indisponível</h3>
        <p>Configure <code>VITE_API_URL</code> para usar sua conta da comunidade.</p>
      </div>
    );
  }

  if (!estaLogado) {
    return (
      <div className="feed-offline glass-card">
        <h3>Entre para ver seu perfil</h3>
        <button className="btn btn-primary" onClick={aoExigirLogin}>Entrar ou criar conta</button>
      </div>
    );
  }

  const exportarDados = async () => {
    const meus = await UsuariosApi.exportarDados();
    ThemeStorage.downloadJSON(meus, 'auravision-meus-dados.json');
  };

  const publicarRascunho = async (id) => {
    await TemasApi.publicar(id);
    carregar();
  };

  const removerTema = async (id) => {
    if (!window.confirm('Remover este tema da comunidade?')) return;
    await TemasApi.remover(id);
    carregar();
  };

  return (
    <div className="perfil-pagina">
      <header className="perfil-cabecalho glass-card">
        {usuario.avatarUrl ? (
          <img className="perfil-avatar" src={usuario.avatarUrl} alt="" />
        ) : (
          <div className="perfil-avatar vazio">{usuario.nome[0]}</div>
        )}

        <div className="perfil-identidade">
          <h2>{usuario.nome}</h2>
          <p>@{usuario.handle} · {usuario.email}</p>
          <div className="feed-card-meta">
            {usuario.emailVerificado ? (
              <span className="theme-badge"><ShieldCheck size={12} /> E-mail confirmado</span>
            ) : (
              <span className="theme-badge alerta">E-mail não confirmado</span>
            )}
            {usuario.provedores?.map((p) => <span key={p} className="theme-badge">{p}</span>)}
            {usuario.papel !== 'user' && <span className="theme-badge">{usuario.papel}</span>}
          </div>
        </div>

        <div className="perfil-numeros">
          <div><strong>{usuario.stats?.temasPublicados ?? 0}</strong><span>temas</span></div>
          <div><strong>{usuario.stats?.downloadsRecebidos ?? 0}</strong><span>downloads</span></div>
          <div><strong>{usuario.stats?.reacoesRecebidas ?? 0}</strong><span>reações</span></div>
        </div>

        <button className="btn btn-secondary btn-sm" onClick={sair}>
          <LogOut size={14} /> Sair
        </button>
      </header>

      <div className="category-tabs">
        {ABAS.map((a) => (
          <button
            key={a.id}
            className={`category-tab ${aba === a.id ? 'active' : ''}`}
            onClick={() => setAba(a.id)}
          >
            {a.id === 'notificacoes' && <Bell size={13} />} {a.rotulo}
          </button>
        ))}
      </div>

      {aviso && <div className="auth-aviso">{aviso}</div>}

      {carregando ? (
        <p className="feed-vazio">Carregando…</p>
      ) : aba === 'conta' ? (
        <div className="perfil-conta glass-card">
          <h4>Seus dados</h4>
          <p>
            A lei te dá direito de levar seus dados embora e de apagar a conta. As duas coisas
            estão aqui, sem precisar pedir para ninguém.
          </p>
          <div className="detalhe-acoes">
            <button className="btn btn-secondary" onClick={exportarDados}>
              <FileJson size={15} /> Exportar meus dados (JSON)
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => AuthApi.sairDeTudo().then(() => window.location.reload())}
            >
              <LogOut size={15} /> Encerrar sessões em todos os aparelhos
            </button>
          </div>

          <h4 className="perfil-perigo">Excluir a conta</h4>
          <p>
            Apaga seu perfil e remove seus temas da comunidade. Seus comentários viram anônimos
            para não quebrar as conversas de outras pessoas. Não dá para desfazer.
          </p>
          <button
            className="btn btn-danger"
            onClick={() => setAviso('Para excluir a conta, confirme a senha em DELETE /users/me — a tela de confirmação entra na próxima versão do painel.')}
          >
            <Trash2 size={15} /> Excluir minha conta
          </button>
        </div>
      ) : aba === 'notificacoes' ? (
        <div className="perfil-notificacoes">
          {dados.length === 0 ? (
            <p className="feed-vazio">Nenhuma notificação por enquanto.</p>
          ) : (
            <>
              <button className="btn btn-secondary btn-sm" onClick={() => SocialApi.marcarTodasLidas().then(carregar)}>
                Marcar todas como lidas
              </button>
              {dados.map((n) => (
                <button
                  key={n.id}
                  className={`perfil-notificacao ${n.lida ? '' : 'nao-lida'}`}
                  onClick={async () => {
                    await SocialApi.marcarLida(n.id).catch(() => {});
                    if (n.tema) aoAbrirTema({ id: n.tema.id });
                    else carregar();
                  }}
                >
                  <span>{n.mensagem}</span>
                  <small>{new Date(n.criadoEm).toLocaleString('pt-BR')}</small>
                </button>
              ))}
            </>
          )}
        </div>
      ) : dados.length === 0 ? (
        <p className="feed-vazio">
          {aba === 'favoritos' ? 'Você ainda não favoritou nenhum tema.' : 'Nada aqui ainda.'}
        </p>
      ) : (
        <div className="feed-grid">
          {dados.map((t) => (
            <article key={t.id} className="feed-card glass-card">
              <button className="feed-card-titulo" onClick={() => aoAbrirTema(t)}>{t.titulo}</button>
              <div className="feed-card-meta">
                <span className="theme-badge">{t.categoria}</span>
                <span className="theme-badge">{t.status}</span>
              </div>
              <div className="feed-card-autor">
                ↓ {t.metrics?.downloads ?? 0} · 💬 {t.metrics?.comentarios ?? 0}
              </div>
              <div className="detalhe-acoes">
                {aba === 'rascunhos' && (
                  <button className="btn btn-primary btn-sm" onClick={() => publicarRascunho(t.id)}>
                    Publicar
                  </button>
                )}
                {aba !== 'favoritos' && (
                  <button className="btn-icon-danger" onClick={() => removerTema(t.id)} title="Remover">
                    <Trash2 size={14} />
                  </button>
                )}
                <a className="btn btn-secondary btn-sm" href={TemasApi.urlDoPacote(t.id)} download>
                  <Download size={13} /> .avtheme
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
