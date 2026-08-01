import { useCallback, useEffect, useRef, useState } from 'react';
import { TemasApi } from '../services/api/themes';

// Feed com cursor e "carregar mais". Estados explícitos de carregando, erro e
// vazio — a tela precisa distinguir "não achei nada" de "não consegui buscar".
export function useFeed(filtros) {
  const [itens, setItens] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState(null);
  const [acordando, setAcordando] = useState(false);

  // Filtros viram string para o efeito não redisparar por identidade de objeto.
  const chave = JSON.stringify(filtros);
  const pedidoAtual = useRef(0);

  const buscar = useCallback(
    async ({ anexar = false, cursorAtual = null } = {}) => {
      const meuPedido = pedidoAtual.current + 1;
      pedidoAtual.current = meuPedido;

      if (anexar) setCarregandoMais(true);
      else {
        setCarregando(true);
        setErro(null);
      }

      // O free tier do Render dorme depois de 15 min: a primeira chamada pode
      // levar ~50s. Sem este aviso a tela parece travada.
      const avisoDeSono = setTimeout(() => setAcordando(true), 3000);

      try {
        const { dados, meta } = await TemasApi.feed({
          ...JSON.parse(chave),
          cursor: cursorAtual ?? undefined
        });
        // Resposta de um filtro antigo chegando atrasada: descarta.
        if (pedidoAtual.current !== meuPedido) return;

        setItens((anteriores) => (anexar ? [...anteriores, ...dados] : dados));
        setCursor(meta?.proximoCursor ?? null);
      } catch (e) {
        if (pedidoAtual.current !== meuPedido) return;
        setErro({ codigo: e.codigo, mensagem: e.mensagem ?? e.message });
      } finally {
        clearTimeout(avisoDeSono);
        if (pedidoAtual.current === meuPedido) {
          setCarregando(false);
          setCarregandoMais(false);
          setAcordando(false);
        }
      }
    },
    [chave]
  );

  useEffect(() => {
    setCursor(null);
    buscar({ anexar: false, cursorAtual: null });
  }, [buscar]);

  return {
    itens,
    carregando,
    carregandoMais,
    erro,
    acordando,
    temMais: Boolean(cursor),
    vazio: !carregando && !erro && itens.length === 0,
    carregarMais: () => cursor && buscar({ anexar: true, cursorAtual: cursor }),
    recarregar: () => buscar({ anexar: false, cursorAtual: null }),
    // Atualização local depois de reagir/favoritar, sem refazer a busca.
    atualizarItem: (id, patch) =>
      setItens((atuais) => atuais.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  };
}
