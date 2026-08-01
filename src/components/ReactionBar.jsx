import React, { useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { SocialApi, REACOES } from '../services/api/social';
import { useAuth } from '../context/AuthContext';

// Barra de reações com atualização otimista: o clique responde na hora e só
// desfaz se a API recusar. Sem isso cada reação teria a latência da rede.
export const ReactionBar = ({ tema, aoAtualizar, aoExigirLogin }) => {
  const { estaLogado } = useAuth();
  const [ocupado, setOcupado] = useState(null);

  const minhas = new Set(tema.minhaReacao ?? []);

  const reagir = async (tipo) => {
    if (!estaLogado) return aoExigirLogin?.();
    if (ocupado) return undefined;

    const jaTinha = minhas.has(tipo);
    const delta = jaTinha ? -1 : 1;

    // Otimista.
    aoAtualizar?.(tema.id, {
      minhaReacao: jaTinha ? [...minhas].filter((t) => t !== tipo) : [...minhas, tipo],
      metrics: {
        ...tema.metrics,
        reacoes: Math.max(0, (tema.metrics?.reacoes ?? 0) + delta),
        reacoesPorTipo: {
          ...tema.metrics?.reacoesPorTipo,
          [tipo]: Math.max(0, (tema.metrics?.reacoesPorTipo?.[tipo] ?? 0) + delta)
        }
      }
    });

    setOcupado(tipo);
    try {
      const resposta = await SocialApi.reagir(tema.id, tipo);
      aoAtualizar?.(tema.id, { minhaReacao: resposta.minhaReacao?.length ? resposta.minhaReacao : null });
    } catch {
      // Desfaz o otimismo.
      aoAtualizar?.(tema.id, {
        minhaReacao: tema.minhaReacao,
        metrics: tema.metrics
      });
    } finally {
      setOcupado(null);
    }
    return undefined;
  };

  const favoritar = async () => {
    if (!estaLogado) return aoExigirLogin?.();

    const novo = !tema.favoritado;
    aoAtualizar?.(tema.id, { favoritado: novo });

    try {
      if (novo) await SocialApi.favoritar(tema.id);
      else await SocialApi.desfavoritar(tema.id);
    } catch {
      aoAtualizar?.(tema.id, { favoritado: !novo });
    }
    return undefined;
  };

  return (
    <div className="reaction-bar">
      {REACOES.map(({ tipo, emoji, rotulo }) => {
        const ativa = minhas.has(tipo);
        const quantidade = tema.metrics?.reacoesPorTipo?.[tipo] ?? 0;

        return (
          <button
            key={tipo}
            className={`reaction-btn ${ativa ? 'ativa' : ''}`}
            onClick={() => reagir(tipo)}
            disabled={ocupado === tipo}
            title={ativa ? `Remover "${rotulo}"` : rotulo}
            aria-pressed={ativa}
          >
            <span className="reaction-emoji">{emoji}</span>
            {quantidade > 0 && <span className="reaction-contagem">{quantidade}</span>}
          </button>
        );
      })}

      <button
        className={`reaction-btn favoritar ${tema.favoritado ? 'ativa' : ''}`}
        onClick={favoritar}
        title={tema.favoritado ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
        aria-pressed={Boolean(tema.favoritado)}
      >
        {tema.favoritado ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
      </button>
    </div>
  );
};
