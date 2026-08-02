import { useEffect, useRef } from 'react';
import { configurarGoogle, mostrarOneTap } from '../services/googleIdentity';

// One Tap: quem já entrou uma vez neste navegador é reconhecido e autenticado
// sem abrir modal nem escolher conta. Quem nunca entrou vê o cartãozinho do
// Google no canto e decide.
//
// Só roda quando faz sentido: comunidade configurada, sessão ainda não
// restaurada e ninguém logado. Uma vez por carga da página — insistir a cada
// render seria assédio, e o Google bloqueia depois de algumas recusas.
export function useGoogleOneTap({ ativo, aoEntrar }) {
  const jaTentou = useRef(false);
  const entrarRef = useRef(aoEntrar);
  entrarRef.current = aoEntrar;

  useEffect(() => {
    if (!ativo || jaTentou.current || typeof window === 'undefined') return;
    jaTentou.current = true;

    configurarGoogle({ aoEntrar: (credential) => entrarRef.current?.(credential) })
      .then(() => mostrarOneTap())
      // Sem client id, sem rede, ou navegador bloqueando: o botão do modal
      // continua sendo o caminho. Falhar aqui não pode aparecer para ninguém.
      .catch(() => {});
  }, [ativo]);
}
