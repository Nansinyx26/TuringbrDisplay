import {
  Activity, Monitor, LayoutPanelLeft, Film, Upload, Sliders,
  Palette, Layers, Users, Send, UserCircle, HelpCircle
} from 'lucide-react';

// Fonte única das abas do painel. A Navbar (visitante) e a Sidebar (logado)
// leem daqui — duas listas separadas sempre acabam divergindo com o tempo.
//
// `disabled` + `motivo`: sem VITE_API_URL a comunidade aparece desabilitada com
// a explicação no title, nunca some sem aviso.
export const construirGruposDeAbas = ({ t, comunidadeDisponivel = false, logado = false }) => {
  const grupos = [
    {
      id: 'painel',
      label: 'Painel',
      itens: [
        { id: 'dashboard', label: t.navDashboard, icon: Activity },
        { id: 'turzxMode', label: t.navTurzxMode, icon: Monitor },
        { id: 'classico', label: t.navClassico, icon: LayoutPanelLeft }
      ]
    },
    {
      id: 'midia',
      label: 'Mídia',
      itens: [
        { id: 'gallery', label: t.navGallery, icon: Film },
        { id: 'upload', label: t.navUpload, icon: Upload },
        { id: 'videoControls', label: t.navControls, icon: Sliders }
      ]
    },
    {
      id: 'estudio',
      label: 'Estúdio',
      itens: [
        { id: 'themeStudio', label: t.navStudio, icon: Palette },
        { id: 'hudShowcase', label: 'Arte & HUDs', icon: Layers, isArt: true }
      ]
    },
    {
      id: 'comunidade',
      label: 'Comunidade',
      itens: [
        {
          id: 'comunidade',
          label: 'Comunidade',
          icon: Users,
          isCommunity: true,
          disabled: !comunidadeDisponivel,
          motivo: 'Configure VITE_API_URL para ver a comunidade.'
        },
        {
          id: 'publicar',
          label: 'Publicar',
          icon: Send,
          isCommunity: true,
          disabled: !comunidadeDisponivel,
          motivo: 'Configure VITE_API_URL para publicar temas.'
        }
      ]
    },
    {
      id: 'ajuda',
      label: 'Ajuda',
      itens: [
        { id: 'guide', label: 'Guia de Conexão', icon: HelpCircle, isGuide: true }
      ]
    }
  ];

  // "Meu perfil" só existe para quem entrou: sem sessão a aba abriria vazia.
  if (logado) {
    const comunidade = grupos.find((g) => g.id === 'comunidade');
    comunidade.itens.push({ id: 'perfil', label: 'Meu Perfil', icon: UserCircle, isCommunity: true });
  }

  return grupos;
};

export const construirListaDeAbas = (opcoes) =>
  construirGruposDeAbas(opcoes).flatMap((grupo) => grupo.itens);

// Classe extra por tipo de aba — guia, arte e comunidade têm cor própria.
export const classeDaAba = (aba) => {
  if (aba.isGuide) return 'guide-tab';
  if (aba.isArt) return 'art-tab';
  if (aba.isCommunity) return 'community-tab';
  return '';
};
