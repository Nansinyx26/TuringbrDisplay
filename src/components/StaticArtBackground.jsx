import React from 'react';

// Fundo artístico preto FIXO do painel.
//
// Nada aqui depende de tema, GIF ou vídeo escolhido: a arte de fundo do site é
// sempre a mesma. Os GIFs/vídeos selecionados valem só para a telinha Turzx
// (prévia 480×320 e manifesto enviado por USB), nunca para o painel.
export const StaticArtBackground = () => (
  <div id="app-art-background" aria-hidden="true">
    <div className="art-layer art-glow" />
    <div className="art-layer art-grid" />
    <div className="art-layer art-scanlines" />
    <div className="art-layer art-vignette" />
  </div>
);
