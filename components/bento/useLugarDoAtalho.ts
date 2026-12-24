'use client';

// Lugar do atalho do Bento. Com a página parada, confere se a bolinha cairia sobre texto, botão ou campo.
// Se cair, sobe até achar um vão; se não houver vão, recolhe na margem da tela, de onde ainda pode ser tocada.
import { useEffect, useState, type RefObject } from 'react';

export interface Lugar {
  /** Quanto o atalho sobe a partir do canto, em px. */
  subida: number;
  /** true: encolhido na margem lateral. */
  recolhido: boolean;
  /** true: some, porque há painel aberto ou teclado virtual. */
  oculto: boolean;
}

const FOLGA = 6;
const PASSO = 10;
const SUBIDA_MAXIMA = 130;
const CONTROLES = 'button, input, select, textarea, summary, label, [role="button"], [role="slider"]';
const DIGITAVEL =
  'textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="file"])';

interface Caixa {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const cruza = (a: Caixa, b: Caixa) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function visivel(el: Element): boolean {
  if (typeof el.checkVisibility !== 'function') return true;
  return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

/** Há texto, controle ou assinatura nesta área da tela? Fotografias e fundos não contam. */
function ocupada(area: Caixa, raiz: Element): boolean {
  const vistos = new Set<Element>();
  const colunas = 5;
  const linhas = 7;
  for (let i = 0; i <= colunas; i++) {
    for (let j = 0; j <= linhas; j++) {
      const x = area.left + ((area.right - area.left) * i) / colunas;
      const y = area.top + ((area.bottom - area.top) * j) / linhas;
      for (const el of document.elementsFromPoint(Math.min(x, window.innerWidth - 1), Math.min(y, window.innerHeight - 1))) {
        if (vistos.has(el) || raiz.contains(el)) continue;
        vistos.add(el);
        if (!visivel(el)) continue;
        // Assinatura, ícones e selos contam como conteúdo; fotografias grandes, não.
        if (el.closest('svg')) return true;
        if (el instanceof HTMLImageElement && el.offsetHeight < 72) return true;
        if (el.matches(CONTROLES)) {
          const r = el.getBoundingClientRect();
          // Um controle grande com foto dentro (a galeria) é fotografia; os demais ficam livres.
          if (!(r.width > 160 && r.height > 160)) return true;
        }
        for (const no of Array.from(el.childNodes)) {
          if (no.nodeType !== Node.TEXT_NODE || !no.textContent?.trim()) continue;
          const faixa = document.createRange();
          faixa.selectNodeContents(no);
          for (const r of Array.from(faixa.getClientRects())) if (r.width > 1 && r.height > 1 && cruza(area, r)) return true;
        }
      }
    }
  }
  return false;
}

function haPainelAberto(raiz: Element): boolean {
  return Array.from(document.querySelectorAll('[aria-modal="true"], dialog[open]')).some((el) => !raiz.contains(el) && visivel(el));
}

function digitandoNoCelular(raiz: Element): boolean {
  const el = document.activeElement;
  return !!el && !raiz.contains(el) && el.matches(DIGITAVEL) && window.matchMedia('(pointer: coarse), (max-width: 760px)').matches;
}

export function useLugarDoAtalho(raizRef: RefObject<HTMLElement | null>, atalhoRef: RefObject<HTMLElement | null>, rota: string): Lugar {
  const [lugar, setLugar] = useState<Lugar>({ subida: 0, recolhido: true, oculto: false });

  useEffect(() => {
    let espera = 0;
    const guardar = (novo: Lugar) =>
      setLugar((a) => (a.subida === novo.subida && a.recolhido === novo.recolhido && a.oculto === novo.oculto ? a : novo));

    const medir = () => {
      const raiz = raizRef.current;
      const atalho = atalhoRef.current;
      if (!raiz || !atalho) return;
      if (haPainelAberto(raiz) || digitandoNoCelular(raiz)) {
        setLugar((a) => (a.oculto ? a : { ...a, oculto: true }));
        return;
      }
      // Posição de repouso, sem depender da transformação em curso.
      const estilo = getComputedStyle(atalho);
      const largura = atalho.offsetWidth;
      const altura = atalho.offsetHeight;
      const direita = document.documentElement.clientWidth - parseFloat(estilo.right);
      const base = window.innerHeight - parseFloat(estilo.bottom);
      const limite = Math.min(SUBIDA_MAXIMA, window.innerHeight * 0.34);
      for (let subida = 0; subida <= limite; subida += PASSO) {
        const area = {
          left: direita - largura - FOLGA,
          right: direita + FOLGA,
          top: base - altura - subida - FOLGA,
          bottom: base - subida + FOLGA,
        };
        if (!ocupada(area, raiz)) return guardar({ subida, recolhido: false, oculto: false });
      }
      guardar({ subida: 0, recolhido: true, oculto: false });
    };

    const agendar = (ms: number) => {
      window.clearTimeout(espera);
      espera = window.setTimeout(medir, ms);
    };
    const aoRolar = () => {
      // Em movimento, a bolinha sai de cima do conteúdo; volta quando a página para.
      // Em telas amplas ela cabe na margem lateral e não precisa se mexer.
      if (window.innerWidth < 1320) setLugar((a) => (a.recolhido || a.oculto ? a : { ...a, recolhido: true }));
      agendar(260);
    };
    const depois = () => agendar(180);

    window.addEventListener('scroll', aoRolar, { passive: true });
    window.addEventListener('resize', depois);
    document.addEventListener('focusin', depois);
    document.addEventListener('focusout', depois);
    document.addEventListener('transitionend', depois);
    const mudancas = new MutationObserver((lista) => {
      if (lista.some((m) => !raizRef.current?.contains(m.target))) depois();
    });
    mudancas.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'aria-expanded', 'aria-hidden', 'inert'] });
    const tamanho = new ResizeObserver(depois);
    tamanho.observe(document.body);
    void document.fonts?.ready.then(depois);
    depois();
    return () => {
      window.clearTimeout(espera);
      window.removeEventListener('scroll', aoRolar);
      window.removeEventListener('resize', depois);
      document.removeEventListener('focusin', depois);
      document.removeEventListener('focusout', depois);
      document.removeEventListener('transitionend', depois);
      mudancas.disconnect();
      tamanho.disconnect();
    };
  }, [raizRef, atalhoRef, rota]);

  return lugar;
}
