import React, { useState } from 'react';
import { Send, AlertCircle, CheckCircle2, Upload as UploadIcon } from 'lucide-react';
import { TemasApi } from '../services/api/themes';
import { useAuth } from '../context/AuthContext';
import { AuthApi } from '../services/api/auth';
import { THEME_CATEGORIES } from '../services/UserPreferences';

const LICENCAS = [
  { id: 'CC-BY', rotulo: 'CC-BY — pode usar dando crédito' },
  { id: 'CC0', rotulo: 'CC0 — domínio público, sem exigências' },
  { id: 'pessoal', rotulo: 'Uso pessoal — sem redistribuir' }
];

// Publica a configuração ATUAL do painel. A pessoa não remonta nada: o que
// está na tela é o que vai para a comunidade.
export const PublishPage = ({ config, aoExigirLogin, aoPublicar }) => {
  const { usuario, estaLogado, podePublicar, comunidadeDisponivel } = useAuth();

  const [form, setForm] = useState({
    titulo: config?.video?.title ? `${config.video.title} · meu HUD` : '',
    descricao: '',
    categoria: 'Cyberpunk',
    tags: '',
    licenca: 'CC-BY',
    visibilidade: 'publico'
  });
  const [enviando, setEnviando] = useState(false);
  const [progresso, setProgresso] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState(null);

  const alterar = (campo) => (e) => setForm((a) => ({ ...a, [campo]: e.target.value }));

  if (!comunidadeDisponivel) {
    return (
      <div className="feed-offline glass-card">
        <h3>Publicação indisponível</h3>
        <p>Configure <code>VITE_API_URL</code> para publicar na comunidade. O painel continua funcionando offline.</p>
      </div>
    );
  }

  if (!estaLogado) {
    return (
      <div className="feed-offline glass-card">
        <h3>Entre para publicar</h3>
        <p>Você precisa de uma conta para compartilhar seu tema com a comunidade.</p>
        <button className="btn btn-primary" onClick={aoExigirLogin}>Entrar ou criar conta</button>
      </div>
    );
  }

  // O fundo enviado pela pessoa vive no IndexedDB do navegador dela. Para
  // publicar, o arquivo precisa subir para o storage — e o painel não guarda
  // o blob original acessível aqui, então oferecemos o caminho do upload.
  const fundoEhLocal = Boolean(config?.video?.isCustom);

  const publicar = async (e) => {
    e.preventDefault();
    setErro(null);
    setResultado(null);
    setEnviando(true);

    try {
      const tags = form.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8);

      const tema = await TemasApi.importarDoPainel({
        titulo: form.titulo,
        descricao: form.descricao,
        categoria: form.categoria,
        tags,
        licenca: form.licenca,
        visibilidade: form.visibilidade,
        publicar: true,
        // A config inteira do painel, exatamente como ela está.
        config
      });

      setResultado(tema);
      aoPublicar?.(tema);
    } catch (erroApi) {
      setErro({ mensagem: erroApi.mensagem, detalhes: erroApi.detalhes ?? [], codigo: erroApi.codigo });
    } finally {
      setEnviando(false);
      setProgresso(null);
    }
  };

  return (
    <div className="publicar-pagina">
      <div className="section-title">
        <h2>Publicar na comunidade</h2>
        <p>
          O tema publicado é exatamente o que está montado agora no painel: cores, estilo de HUD,
          blocos ligados e posição de cada um na telinha 480×320.
        </p>
      </div>

      {!podePublicar && (
        <div className="auth-erro">
          <AlertCircle size={15} />
          <div>
            <strong>Confirme seu e-mail para publicar.</strong>
            <button
              className="btn-link"
              onClick={() => AuthApi.reenviarVerificacao(usuario.email).catch(() => {})}
            >
              Reenviar o e-mail de confirmação
            </button>
          </div>
        </div>
      )}

      <div className="publicar-resumo glass-card">
        <h4>O que vai junto</h4>
        <ul>
          <li>Paleta: <strong>{config?.theme}</strong> ({config?.customColors?.primary})</li>
          <li>HUD: <strong>{config?.hud?.style}</strong>, {Object.values(config?.hud?.layout ?? {}).filter(Boolean).length} blocos ligados</li>
          <li>Fundo: <strong>{config?.video?.title ?? '—'}</strong> ({config?.video?.type})</li>
        </ul>
      </div>

      {fundoEhLocal && (
        <div className="auth-erro">
          <AlertCircle size={15} />
          <div>
            <strong>Este fundo é um arquivo seu, que só existe neste navegador.</strong>
            <p>
              Use a aba <UploadIcon size={12} /> <em>Upload</em> e o botão “Publicar na comunidade”
              para enviar o arquivo junto, ou escolha uma cena do pacote nativo antes de publicar.
            </p>
          </div>
        </div>
      )}

      <form className="publicar-form glass-card" onSubmit={publicar}>
        <label>
          <span>Título</span>
          <input
            type="text" value={form.titulo} onChange={alterar('titulo')}
            required minLength={3} maxLength={60} placeholder="Ex.: Matrix Cyber na Turzx"
          />
        </label>

        <label>
          <span>Descrição</span>
          <textarea
            value={form.descricao} onChange={alterar('descricao')} maxLength={800} rows={3}
            placeholder="Conte o que inspirou o tema e onde ele fica melhor."
          />
        </label>

        <div className="publicar-linha">
          <label>
            <span>Categoria</span>
            <select value={form.categoria} onChange={alterar('categoria')}>
              {THEME_CATEGORIES.filter((c) => c !== 'Todos').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <label>
            <span>Licença</span>
            <select value={form.licenca} onChange={alterar('licenca')}>
              {LICENCAS.map((l) => <option key={l.id} value={l.id}>{l.rotulo}</option>)}
            </select>
          </label>

          <label>
            <span>Visibilidade</span>
            <select value={form.visibilidade} onChange={alterar('visibilidade')}>
              <option value="publico">Público — aparece no feed</option>
              <option value="nao_listado">Não listado — só por link</option>
            </select>
          </label>
        </div>

        <label>
          <span>Tags (até 8, separadas por vírgula)</span>
          <input
            type="text" value={form.tags} onChange={alterar('tags')}
            placeholder="matrix, verde, minimalista"
          />
        </label>

        {erro && (
          <div className="auth-erro">
            <AlertCircle size={15} />
            <div>
              <strong>{erro.mensagem}</strong>
              {erro.detalhes?.length > 0 && (
                <ul>{erro.detalhes.map((d, i) => <li key={i}>{d.campo}: {d.mensagem}</li>)}</ul>
              )}
            </div>
          </div>
        )}

        {resultado && (
          <div className="publicar-sucesso">
            <CheckCircle2 size={16} />
            <div>
              <strong>Tema publicado!</strong>
              <p>“{resultado.titulo}” já está no feed da comunidade.</p>
            </div>
          </div>
        )}

        {progresso !== null && (
          <div className="publicar-progresso"><div style={{ width: `${progresso}%` }} /></div>
        )}

        <button type="submit" className="btn btn-primary" disabled={enviando || !podePublicar}>
          <Send size={16} /> {enviando ? 'Publicando…' : 'Publicar tema'}
        </button>
      </form>
    </div>
  );
};
