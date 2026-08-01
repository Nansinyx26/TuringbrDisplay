import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Wand2, Package, Flag, Loader } from 'lucide-react';
import { TemasApi } from '../services/api/themes';
import { SocialApi } from '../services/api/social';
import { useAuth } from '../context/AuthContext';
import { ReactionBar } from '../components/ReactionBar';
import { CommentList } from '../components/CommentList';
import { ThemeStorage } from '../services/ThemeStorage';
import { configDoManifest } from '../services/manifestParaConfig';

export const ThemeDetailPage = ({ temaId, aoVoltar, aoAplicarNoPainel, aoExigirLogin }) => {
  const { estaLogado } = useAuth();
  const [tema, setTema] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    setErro(null);

    TemasApi.detalhe(temaId)
      .then((d) => vivo && setTema(d))
      .catch((e) => vivo && setErro(e.mensagem ?? 'Não foi possível abrir este tema.'))
      .finally(() => vivo && setCarregando(false));

    return () => {
      vivo = false;
    };
  }, [temaId]);

  const aplicar = async () => {
    try {
      // Baixa o manifest oficial (conta como download) e aplica no painel.
      const pacote = await TemasApi.manifest(tema.id);
      aoAplicarNoPainel(configDoManifest(pacote.manifest, pacote.fundo));
      setAviso(`Tema "${tema.titulo}" aplicado no seu painel!`);
    } catch (e) {
      setAviso(e.mensagem ?? 'Não foi possível aplicar o tema.');
    }
  };

  const denunciar = async () => {
    if (!estaLogado) return aoExigirLogin?.();
    const motivo = window.prompt(
      'Motivo (spam, conteudo_improprio, plagio, direitos_autorais, outro):',
      'plagio'
    );
    if (!motivo) return undefined;
    try {
      await SocialApi.denunciar('theme', tema.id, motivo, '');
      setAviso('Denúncia registrada. Nossa moderação vai analisar.');
    } catch (e) {
      setAviso(e.mensagem ?? 'Não foi possível enviar a denúncia.');
    }
    return undefined;
  };

  if (carregando) {
    return (
      <div className="detalhe-carregando">
        <Loader size={22} className="girando" /> Carregando tema…
      </div>
    );
  }

  if (erro || !tema) {
    return (
      <div className="feed-erro">
        <strong>{erro ?? 'Tema não encontrado.'}</strong>
        <button className="btn btn-secondary btn-sm" onClick={aoVoltar}>Voltar ao feed</button>
      </div>
    );
  }

  const base = import.meta.env.BASE_URL || '/';
  const previa =
    tema.midia?.url ??
    tema.capa?.url480 ??
    (tema.fundo?.sceneId ? `${base}gifs/${tema.fundo.sceneId}.gif` : null);

  return (
    <div className="detalhe-pagina">
      <button className="btn btn-secondary btn-sm" onClick={aoVoltar}>
        <ArrowLeft size={14} /> Voltar ao feed
      </button>

      <div className="detalhe-topo">
        {/* Prévia no tamanho real da telinha: 480×320, sem esticar. */}
        <div className="detalhe-previa" style={{ borderColor: tema.cores?.primary }}>
          {previa ? <img src={previa} alt={tema.titulo} width={480} height={320} /> : null}
          <span className="feed-card-resolucao">{tema.resolucao}</span>
        </div>

        <div className="detalhe-info">
          <h2>{tema.titulo}</h2>
          <p className="detalhe-autor">
            por <strong>@{tema.autor?.handle}</strong> · {tema.licenca}
            {tema.oficial && <span className="feed-card-oficial">Oficial</span>}
          </p>

          {tema.descricao && <p className="detalhe-descricao">{tema.descricao}</p>}

          <div className="feed-card-meta">
            <span className="theme-badge">{tema.categoria}</span>
            {tema.hudStyle && <span className="theme-badge">HUD {tema.hudStyle}</span>}
            {tema.tags?.map((t) => <span key={t} className="theme-badge">#{t}</span>)}
          </div>

          <div className="detalhe-numeros">
            <span>↓ {tema.metrics?.downloads ?? 0} downloads</span>
            <span>👁 {tema.metrics?.visualizacoes ?? 0} visualizações</span>
            <span>💬 {tema.metrics?.comentarios ?? 0} comentários</span>
          </div>

          <ReactionBar
            tema={tema}
            aoAtualizar={(_, patch) => setTema((atual) => ({ ...atual, ...patch }))}
            aoExigirLogin={aoExigirLogin}
          />

          <div className="detalhe-acoes">
            <button className="btn btn-primary" onClick={aplicar}>
              <Wand2 size={15} /> Aplicar no meu painel
            </button>
            <a
              className="btn btn-secondary"
              href={TemasApi.urlDoPacote(tema.id)}
              download
              title="Pacote .avtheme com manifest, capa e mídia"
            >
              <Package size={15} /> Baixar .avtheme
            </a>
            <button
              className="btn btn-secondary"
              onClick={async () => {
                const pacote = await TemasApi.manifest(tema.id);
                ThemeStorage.downloadJSON(pacote, `${tema.slug}.json`);
              }}
            >
              <Download size={15} /> Só o JSON
            </button>
            <button className="btn-icon-danger" onClick={denunciar} title="Denunciar tema">
              <Flag size={14} />
            </button>
          </div>

          {aviso && <div className="auth-aviso">{aviso}</div>}
        </div>
      </div>

      <CommentList temaId={tema.id} aoExigirLogin={aoExigirLogin} />
    </div>
  );
};
