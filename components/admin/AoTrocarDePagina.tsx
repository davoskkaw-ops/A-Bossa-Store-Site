'use client';

import { useEffect } from 'react';

/** Lista no meio da tela: trocar de página volta para o título dela, e não para o alto. Endereço com âncora própria fica como está. */
export function AoTrocarDePagina({ ancora, pagina }: { ancora: string; pagina: number }) {
  useEffect(() => {
    if (!window.location.hash && new URLSearchParams(window.location.search).has('pagina')) document.getElementById(ancora)?.scrollIntoView();
  }, [ancora, pagina]);
  return null;
}
