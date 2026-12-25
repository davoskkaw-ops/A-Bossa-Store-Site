'use client';

// Lugar do atalho do Bento. Com a página parada, confere se a bolinha cairia sobre texto, botão ou campo.
// Se cair, sobe até achar um vão; se não houver vão, encosta na borda, na altura mais próxima em que não cobre botão,
// link nem campo. Encostada, mostra os olhos e guarda 44 px de toque.
import { useEffect, useState, type RefObject } from 'react';

export interface Lugar {
  /** Quanto o atalho sobe a partir do canto, em px. */
  subida: number;
  /** true: encostado na borda da tela, com parte da esfera à vista. */
  recolhido: boolean;
  /** true: a página está rolando, ainda não foi medida ou não tem lugar livre. Fica só a ponta, que não recebe toque. */
  passando: boolean;
  /** true: some, porque há painel aberto ou teclado virtual. */
  oculto: boolean;
}

const FOLGA = 6;
const PASSO = 10;
const SUBIDA_MAXIMA = 130;
/** Encostado, ocupa menos e pode procurar até perto do cabeçalho. */
const CABECALHO = 96;
const LARGURA_RECOLHIDO = 44;
const CONTROLES = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="slider"]';
const DIGITAVEL =
  'textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="file"])';

interface Caixa {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const cruza = (a: Caixa, b: Caixa) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** O campo do código de seis dígitos é transparente (as casas mostram o que se digita), mas recebe o toque: conta como à vista. */
function visivel(el: Element): boolean {
  if (typeof el.checkVisibility !== 'function') return true;
  return el.checkVisibility({ opacityProperty: !el.matches(DIGITAVEL), visibilityProperty: true });
}

/** Há texto, controle ou assinatura nesta área da tela? Fotografias e fundos não contam. */
function ocupada(area: Caixa, raiz: Element, soControles = false): boolean {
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
        if (el.matches(CONTROLES)) {
          const r = el.getBoundingClientRect();
          // Um controle grande com foto dentro (a galeria) é fotografia; os demais ficam livres.
          if (!(r.width > 160 && r.height > 160)) return true;
        }
        if (soControles) continue;
        // Assinatura, ícones e selos contam como conteúdo; fotografias grandes, não.
        if (el.closest('svg')) return true;
        if (el instanceof HTMLImageElement && el.offsetHeight < 72) return true;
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
  const [lugar, setLugar] = useState<Lugar>({ subida: 0, recolhido: true, passando: true, oculto: false });

  useEffect(() => {
    let espera = 0;
    const guardar = (novo: Lugar) =>
      setLugar((a) => (a.subida === novo.subida && a.recolhido === novo.recolhido && a.passando === novo.passando && a.oculto === novo.oculto ? a : novo));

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
      const faixa = (left: number, right: number, subida: number): Caixa => ({ left, right, top: base - altura - subida - FOLGA, bottom: base - subida + FOLGA });
      const procurar = (limite: number, livre: (subida: number) => boolean) => {
        for (let subida = 0; subida <= limite; subida += PASSO) if (livre(subida)) return subida;
        return null;
      };
      const inteiro = procurar(Math.min(SUBIDA_MAXIMA, window.innerHeight * 0.34), (s) => !ocupada(faixa(direita - largura - FOLGA, direita + FOLGA, s), raiz));
      if (inteiro !== null) return guardar({ subida: inteiro, recolhido: false, passando: false, oculto: false });
      const borda = document.documentElement.clientWidth;
      const alto = base - altura - CABECALHO;
      // Primeiro um lugar vazio; depois, um em que só fique sobre a ponta de um texto, nunca de um botão.
      const encostado =
        procurar(alto, (s) => !ocupada(faixa(borda - LARGURA_RECOLHIDO - FOLGA, borda, s), raiz)) ??
        procurar(alto, (s) => !ocupada({ left: borda - LARGURA_RECOLHIDO, right: borda, top: base - altura - s, bottom: base - s }, raiz, true));
      // Tela tomada por campos e botões de ponta a ponta: fica só a ponta na margem, sem cobrir nada, até a página andar.
      guardar({ subida: encostado ?? 0, recolhido: true, passando: encostado === null, oculto: false });
    };

    const agendar = (ms: number) => {
      window.clearTimeout(espera);
      espera = window.setTimeout(medir, ms);
    };
    const aoRolar = () => {
      // Em movimento, a bolinha sai de cima do conteúdo; volta quando a página para.
      // Em telas amplas ela cabe na margem lateral e não precisa se mexer.
      if (window.innerWidth < 1320) setLugar((a) => (a.passando || a.oculto ? a : { ...a, recolhido: true, passando: true }));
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
