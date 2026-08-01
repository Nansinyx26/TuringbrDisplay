import { useCallback, useEffect, useState } from 'react';

// GitHub Pages não faz fallback de SPA: /tema/xyz devolveria 404 do servidor.
// Hash routing resolve sem depender de configuração de host — e o painel já
// funcionava por abas, então não vale trazer um router inteiro para isto.
//
//   #/feed            #/tema/<id-ou-slug>            #/publicar            #/perfil

// O painel também é renderizado fora do navegador (tools/smoke.mjs monta cada
// aba em SSR para pegar crash de render). Sem esta guarda, o hook derruba o
// smoke inteiro no primeiro useState.
const ehNavegador = typeof window !== 'undefined';

function lerRota() {
  if (!ehNavegador) return { nome: null, parametro: null };

  const bruto = (window.location.hash || '').replace(/^#\/?/, '');
  const [nome, parametro] = bruto.split('/');
  return { nome: nome || null, parametro: parametro ? decodeURIComponent(parametro) : null };
}

export function useHashRoute() {
  const [rota, setRota] = useState(lerRota);

  useEffect(() => {
    if (!ehNavegador) return undefined;
    const aoMudar = () => setRota(lerRota());
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);

  const navegar = useCallback((nome, parametro) => {
    if (!ehNavegador) return;
    const destino = parametro ? `#/${nome}/${encodeURIComponent(parametro)}` : `#/${nome}`;
    if (window.location.hash === destino) setRota(lerRota());
    else window.location.hash = destino;
  }, []);

  const limpar = useCallback(() => {
    if (!ehNavegador) return;
    // history.replaceState em vez de hash = '' para não empilhar entrada vazia.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setRota({ nome: null, parametro: null });
  }, []);

  return { rota, navegar, limpar };
}
