'use client';

// Marca com data-falhou a fotografia que não carregou; o estilo (app/globals.css) tira de cena o ícone quebrado do
// navegador e o texto solto por cima dos botões. O texto alternativo continua na página para leitores de tela.
import { useEffect } from 'react';

const semImagem = (img: HTMLImageElement) =>
  // Desenho em SVG pode não ter medida própria mesmo depois de carregado: medida zero não quer dizer falha.
  img.complete && img.naturalWidth === 0 && !!img.currentSrc && !img.currentSrc.endsWith('.svg');

export function FotosQueFalham() {
  useEffect(() => {
    // "error" e "load" de imagem não sobem na árvore: só a fase de captura os alcança.
    const aoFalhar = (e: Event) => {
      if (e.target instanceof HTMLImageElement) e.target.dataset.falhou = '';
    };
    const aoCarregar = (e: Event) => {
      if (e.target instanceof HTMLImageElement) delete e.target.dataset.falhou;
    };
    document.addEventListener('error', aoFalhar, true);
    document.addEventListener('load', aoCarregar, true);
    // Fotos do HTML inicial podem ter falhado antes de este código existir na página.
    for (const img of document.images) if (semImagem(img)) img.dataset.falhou = '';
    return () => {
      document.removeEventListener('error', aoFalhar, true);
      document.removeEventListener('load', aoCarregar, true);
    };
  }, []);
  return null;
}
