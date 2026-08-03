import { useState, useEffect, useCallback } from 'react';

// Instalação do PWA (botão "Instalar no PC").
//
// O evento `beforeinstallprompt` só dispara uma vez e precisa ser guardado —
// por isso o hook segura o prompt em estado em vez de pedir na hora do clique.
export function usePwaInstall() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const instalar = useCallback(async () => {
    if (!installPrompt) {
      alert('Para instalar no PC:\n\nNo Chrome ou Edge, clique no ícone de computador/instalação no canto direito da barra de endereço URL!');
      return;
    }
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  return { isInstalled, instalar };
}
