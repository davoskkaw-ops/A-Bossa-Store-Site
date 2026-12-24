'use client';

// Galeria da peça (prompt, seção 11): a cor em foco fica grande e nítida no centro; as outras cores aparecem
// menores e desfocadas dos lados. Arrastar (mouse ou dedo), as setas do teclado ou um toque na vizinha trazem
// a outra cor para o centro, e a escolha de cor da coluna de compra acompanha. O ícone de ampliar abre as fotos
// daquela cor em tela cheia, com zoom no ponto tocado, arrasto da imagem e a foto no corpo.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/site/Icons';
import { Foto, fotoInfo } from '@/components/ui/Foto';
import { FotoPeca } from '@/components/ui/FotoPeca';
import type { ImageView } from './product-options';
import styles from './produto.module.css';

interface FotoDaVista {
  id: string;
  src: string;
  alt: string;
  /** Recorte com transparência: a peça flutua sobre o marfim, com sombra de contato. */
  recorte: boolean;
  /** Foto no corpo. */
  corpo: boolean;
  /** Foto de estúdio (retangular, fundo claro): aparece sem caixa, com o fundo igualado ao da página. */
  funde: boolean;
  /** Proporção da foto (largura / altura). */
  prop: number;
  /** Proporção no palco: a da foto, menos na cena ambientada, que em telas estreitas perde só as laterais do cenário. */
  propPalco: number;
}

/** Uma vista é uma cor da peça com as fotos dela. A primeira foto é a principal (o recorte, quando existe). */
interface Vista {
  cor?: string;
  fotos: FotoDaVista[];
}

type Posicao = 'centro' | 'esq' | 'dir' | 'fora-esq' | 'fora-dir';

/**
 * Foto retangular bem mais larga que alta é uma cena ambientada (relógio sobre a pedra): fica nítida, de borda
 * a borda. As demais são fotos de estúdio com fundo claro: o fundo se funde ao marfim da página.
 */
const PROPORCAO_DE_CENA = 1.6;
/** Quadro da cena no celular e no tablet: quase quadrado, para a peça aparecer grande. No computador, vale a foto inteira. */
const PROPORCAO_DA_CENA_NO_PALCO = 1.1;

/** Largura da peça central no palco (atributo sizes). */
const LARGURA_NO_PALCO = '(min-width: 900px) 36vw, 62vw';
/** Em telas estreitas, a cena passa das laterais do quadro: precisa de um arquivo mais largo. */
const LARGURA_DA_CENA = '(min-width: 900px) 55vw, 150vw';
/** Largura das fotos ampliadas, já contando o zoom. */
const LARGURA_AMPLIADA = '(min-width: 900px) 130vw, 200vw';

/** Distância do arrasto horizontal (px) que troca de vista. */
const ARRASTO_TROCA = 56;
/** Ampliação do zoom nas fotos em tela cheia. */
const ZOOM = 2;
/** Passo do deslocamento da foto ampliada pelas setas do teclado (px). */
const PASSO_TECLADO = 80;

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function posicaoDe(d: number): Posicao {
  if (d === 0) return 'centro';
  if (d === -1) return 'esq';
  if (d === 1) return 'dir';
  return d < 0 ? 'fora-esq' : 'fora-dir';
}

function proporcaoDe(src: string): number {
  const info = fotoInfo(src);
  // Foto enviada pelo painel, fora do conjunto gerado: vale a proporção do catálogo.
  return info ? info.w / info.h : 2 / 3;
}

function variavel(nome: string, valor: number | string): CSSProperties {
  return { [nome]: valor } as CSSProperties;
}

/** Principal primeiro (recorte, senão a foto em repouso), depois as demais fotos da peça e, por fim, as fotos no corpo. */
function ordenar(lista: FotoDaVista[]): FotoDaVista[] {
  const principal = lista.find((f) => f.recorte) ?? lista.find((f) => !f.corpo) ?? lista[0];
  const resto = lista.filter((f) => f !== principal);
  return [principal, ...resto.filter((f) => !f.corpo), ...resto.filter((f) => f.corpo)];
}

/**
 * Agrupa as fotos por cor, na ordem das cores da peça. Fotos sem cor valem para todas.
 * No palco, a segunda cor fica à esquerda da primeira e a terceira à direita, como na tela aprovada.
 */
function montarVistas(images: ImageView[], cores: string[]): Vista[] {
  const fotos = images
    .filter((i): i is ImageView & { src: string } => typeof i.src === 'string' && i.src.length > 0)
    .map((i) => {
      const recorte = i.recorte ?? fotoInfo(i.src)?.alfa ?? false;
      const prop = proporcaoDe(i.src);
      return {
        id: i.id,
        src: i.src,
        alt: i.alt,
        recorte,
        corpo: i.kind === 'corpo',
        funde: !recorte && prop < PROPORCAO_DE_CENA,
        prop,
        propPalco: !recorte && prop >= PROPORCAO_DE_CENA ? PROPORCAO_DA_CENA_NO_PALCO : prop,
        cor: i.color,
      };
    });
  if (fotos.length === 0) return [];
  const gerais = fotos.filter((f) => !f.cor);
  const comFoto = cores.filter((c) => fotos.some((f) => f.cor === c));
  if (comFoto.length === 0) return [{ fotos: ordenar(fotos) }];
  const vistas = comFoto.map((c) => ({ cor: c, fotos: ordenar([...fotos.filter((f) => f.cor === c), ...gerais]) }));
  return vistas.length >= 2 ? [vistas[1], vistas[0], ...vistas.slice(2)] : vistas;
}

function IconeAmpliar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.4 15.4L21 21M10.5 7.9v5.2M7.9 10.5h5.2" />
    </svg>
  );
}

function IconeReduzir() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.4 15.4L21 21M7.9 10.5h5.2" />
    </svg>
  );
}

function IconeTelaCheia({ ativa }: { ativa: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ativa ? <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" /> : <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />}
    </svg>
  );
}

export interface ProductGalleryProps {
  name: string;
  images: ImageView[];
  /** Cores da peça, na ordem da coluna de compra. */
  colors?: string[];
  /** Cor escolhida na coluna de compra. */
  color?: string;
  /** A galeria trouxe outra cor para o centro (arrasto, teclado ou toque na vizinha). */
  onColorChange?: (color: string) => void;
}

export function ProductGallery({ name, images, colors, color, onColorChange }: ProductGalleryProps) {
  const vistas = useMemo(
    () => montarVistas(images, colors ?? Array.from(new Set(images.map((i) => i.color).filter((c): c is string => !!c)))),
    [images, colors],
  );
  const n = vistas.length;
  // Com três cores ou mais, a fila dá a volta: sempre há uma vizinha de cada lado.
  const anel = n >= 3;

  // Posição absoluta da vista central. No anel, cresce ou diminui sem limite; a vista é o resto da divisão.
  const [pos, setPos] = useState(() => {
    const k = vistas.findIndex((v) => v.cor !== undefined && v.cor === color);
    return k >= 0 ? k : Math.min(1, Math.max(n - 1, 0));
  });
  const [visor, setVisor] = useState<number | null>(null);
  const [montado, setMontado] = useState(false);

  const palco = useRef<HTMLDivElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const gesto = useRef<{ x: number; y: number; ativo: boolean } | null>(null);
  const arrastou = useRef(false);
  const origem = useRef<HTMLElement | null>(null);

  useEffect(() => setMontado(true), []);

  // A cor escolhida na coluna de compra traz a vista correspondente para o centro, pelo caminho mais curto.
  useEffect(() => {
    if (color === undefined || n === 0) return;
    const alvo = vistas.findIndex((v) => v.cor === color);
    if (alvo < 0) return;
    setPos((p) => {
      const atual = mod(p, n);
      if (atual === alvo) return p;
      if (!anel) return alvo;
      let delta = mod(alvo - atual, n);
      if (delta > n / 2) delta -= n;
      return p + delta;
    });
  }, [color, vistas, n, anel]);

  if (n === 0) {
    return (
      <div className={styles.galeria} data-vistas="uma">
        <div className={styles.palco}>
          <FotoPeca alt={name} className={styles.semFoto} />
        </div>
      </div>
    );
  }

  const foco = mod(pos, n);
  const vista = vistas[foco];
  const principal = vista.fotos[0];
  // "Ver no corpo" só aparece quando a foto principal não é, ela mesma, no corpo.
  const indiceCorpo = principal.corpo ? -1 : vista.fotos.findIndex((f, k) => k > 0 && f.corpo);
  const haFotoPorCor = vistas.some((v) => v.cor !== undefined);
  const corSemFoto = color !== undefined && haFotoPorCor && !vistas.some((v) => v.cor === color);

  const lugares = anel
    ? [-2, -1, 0, 1, 2].map((d) => ({ chave: pos + d, v: vistas[mod(pos + d, n)], d }))
    : vistas.map((v, i) => ({ chave: i, v, d: i - pos }));

  function irPara(novo: number) {
    if (n < 2 || novo === pos) return;
    if (!anel && (novo < 0 || novo >= n)) return;
    setPos(novo);
    const cor = vistas[mod(novo, n)].cor;
    if (cor !== undefined && cor !== color) onColorChange?.(cor);
  }

  function abrir(indice: number, quem: HTMLElement | null) {
    origem.current = quem;
    setVisor(indice);
  }

  function fechar() {
    setVisor(null);
    // O foco volta para o controle que abriu as fotos.
    origem.current?.focus();
  }

  // Gesto horizontal troca a cor. A rolagem vertical continua nativa (touch-action: pan-y no palco).
  function aoPressionar(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gesto.current = { x: e.clientX, y: e.clientY, ativo: false };
    arrastou.current = false;
  }

  function aoMover(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || n < 2) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.ativo) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      g.ativo = true;
      arrastou.current = true;
      trilho.current?.classList.add(styles.trilhoSolto);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Sem captura, o gesto termina ao sair do palco.
      }
    }
    const noLimite = !anel && ((dx > 0 && pos === 0) || (dx < 0 && pos === n - 1));
    trilho.current?.style.setProperty('--arrasto', `${Math.round(dx * (noLimite ? 0.25 : 0.7))}px`);
  }

  function aoSoltar(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return;
    trilho.current?.classList.remove(styles.trilhoSolto);
    trilho.current?.style.setProperty('--arrasto', '0px');
    if (!g.ativo || e.type === 'pointercancel') return;
    const dx = e.clientX - g.x;
    if (dx <= -ARRASTO_TROCA) irPara(pos + 1);
    else if (dx >= ARRASTO_TROCA) irPara(pos - 1);
  }

  function aoTeclar(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      irPara(pos + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      irPara(pos - 1);
    }
  }

  const variasVistas = n > 1;
  // No celular, o palco reserva a altura da foto principal mais alta; recortes guardam lugar para a sombra.
  const principais = vistas.map((v) => v.fotos[0]);
  const reserva = {
    ...variavel('--a-palco', Math.min(...principais.map((f) => f.propPalco))),
    ...variavel('--k-palco', principais.some((f) => f.recorte) ? 1.13 : 1.04),
  };

  return (
    <div className={styles.galeria} data-vistas={variasVistas ? 'varias' : 'uma'} style={reserva}>
      <div
        ref={palco}
        className={styles.palco}
        role={variasVistas ? 'group' : undefined}
        aria-roledescription={variasVistas ? 'carrossel' : undefined}
        aria-label={variasVistas ? `Cores de ${name}. Use as setas para trocar de cor.` : undefined}
        tabIndex={variasVistas ? 0 : undefined}
        onKeyDown={variasVistas ? aoTeclar : undefined}
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
      >
        <div ref={trilho} className={styles.trilho} style={variavel('--a-foco', principal.propPalco)}>
          {lugares.map(({ chave, v, d }) => {
            const f = v.fotos[0];
            const central = d === 0;
            const longe = Math.abs(d) > 1;
            return (
              <div
                key={chave}
                className={styles.figura}
                data-pos={posicaoDe(d)}
                data-recorte={f.recorte ? 'sim' : 'nao'}
                data-cena={f.propPalco !== f.prop ? 'sim' : undefined}
                style={{ ...variavel('--a', f.propPalco), ...variavel('--a-foto', f.prop) }}
                inert={longe}
                aria-hidden={longe ? true : undefined}
              >
                <span
                  className={`${styles.figuraFoto} quadro-foto`}
                  data-fundo={f.funde ? 'funde' : f.propPalco !== f.prop ? 'cena' : undefined}
                  onClick={
                    central
                      ? (e: ReactMouseEvent<HTMLSpanElement>) => {
                          // Depois de um arrasto, o clique não abre as fotos.
                          if (e.detail > 0 && arrastou.current) return;
                          abrir(0, palco.current?.parentElement?.querySelector<HTMLElement>('[data-ampliar]') ?? null);
                        }
                      : undefined
                  }
                >
                  <Foto src={f.src} alt={central ? f.alt : ''} sizes={f.propPalco !== f.prop ? LARGURA_DA_CENA : LARGURA_NO_PALCO} priority={central} />
                </span>
                {f.recorte ? <span className={styles.sombra} aria-hidden="true" /> : null}
                {!central && !longe ? (
                  <button
                    type="button"
                    className={styles.vizinha}
                    aria-label={`Ver na cor ${v.cor}`}
                    onClick={(e) => {
                      if (e.detail > 0 && arrastou.current) return;
                      irPara(pos + d);
                      // Este botão sai de cena com a troca: o foco passa ao palco, onde as setas continuam valendo.
                      palco.current?.focus({ preventScroll: true });
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.ferramentas}>
        <button
          type="button"
          className="icon-btn"
          data-ampliar=""
          aria-label="Ampliar foto"
          aria-haspopup="dialog"
          onClick={(e) => abrir(0, e.currentTarget)}
        >
          <IconeAmpliar />
        </button>
        {indiceCorpo > 0 ? (
          <button type="button" className={styles.verCorpo} aria-haspopup="dialog" onClick={(e) => abrir(indiceCorpo, e.currentTarget)}>
            Ver no corpo
          </button>
        ) : null}
      </div>

      {variasVistas ? (
        <p className="sr-only" aria-live="polite">
          {vista.cor ? `Cor em foco: ${vista.cor}.` : ''}
        </p>
      ) : null}

      {corSemFoto ? (
        <p className={styles.avisoGaleria} role="status">
          Ainda não há foto na cor {color}.{vista.cor ? ` A foto mostra a cor ${vista.cor}.` : ' Mostrando a foto geral.'}
        </p>
      ) : null}

      {montado && visor !== null
        ? createPortal(<Visor nome={name} fotos={vista.fotos} inicio={visor} aoFechar={fechar} />, document.body)
        : null}
    </div>
  );
}

/** Fotos da cor em foco, em tela cheia: troca por arrasto, setas ou toque na vizinha; zoom no ponto tocado. */
function Visor({ nome, fotos, inicio, aoFechar }: { nome: string; fotos: FotoDaVista[]; inicio: number; aoFechar: () => void }) {
  const total = fotos.length;
  const [indice, setIndice] = useState(() => Math.min(Math.max(inicio, 0), total - 1));
  const [zoom, setZoom] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [arrastando, setArrastando] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  const [podeTelaCheia, setPodeTelaCheia] = useState(false);
  // A foto principal já está carregada no tamanho do palco: ela aparece na hora e a versão ampla entra em seguida.
  const [ampla, setAmpla] = useState(false);

  const raiz = useRef<HTMLDivElement>(null);
  const botaoFechar = useRef<HTMLButtonElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const central = useRef<HTMLDivElement | null>(null);
  const gesto = useRef<{ x: number; y: number; ativo: boolean; panX: number; panY: number } | null>(null);
  const arrastou = useRef(false);
  // O teclado é ouvido no documento; a referência guarda sempre a função da renderização atual.
  const teclado = useRef<(e: KeyboardEvent) => void>(() => {});

  const foto = fotos[indice];

  /** Mantém a foto ampliada dentro do alcance: nenhuma borda passa do centro da própria caixa. */
  function limitar(x: number, y: number): { x: number; y: number } {
    const el = central.current;
    if (!el) return { x, y };
    const mx = ((ZOOM - 1) * el.offsetWidth) / 2;
    const my = ((ZOOM - 1) * el.offsetHeight) / 2;
    return { x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
  }

  function reduzir() {
    setZoom(false);
    setPan({ x: 0, y: 0 });
  }

  /** Amplia mantendo sob o cursor (ou o dedo) o ponto escolhido. Sem ponto, amplia a partir do centro. */
  function ampliar(ponto?: { x: number; y: number }) {
    const el = central.current;
    if (ponto && el) {
      const r = el.getBoundingClientRect();
      setPan(limitar((r.left + r.width / 2 - ponto.x) * (ZOOM - 1), (r.top + r.height / 2 - ponto.y) * (ZOOM - 1)));
    } else {
      setPan({ x: 0, y: 0 });
    }
    setZoom(true);
  }

  function irPara(i: number) {
    if (i < 0 || i >= total || i === indice) return;
    reduzir();
    setIndice(i);
  }

  function alternarTelaCheia() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void raiz.current?.requestFullscreen?.().catch(() => {});
    }
  }

  teclado.current = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (zoom) reduzir();
      else aoFechar();
      return;
    }
    if (e.key === 'Tab') {
      // O foco fica dentro das fotos ampliadas.
      const focaveis = Array.from(raiz.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []).filter(
        (el) => !el.closest('[inert]') && el.offsetParent !== null,
      );
      if (focaveis.length === 0) return;
      const atual = focaveis.indexOf(document.activeElement as HTMLElement);
      const proximo = e.shiftKey ? (atual <= 0 ? focaveis.length - 1 : atual - 1) : atual === focaveis.length - 1 ? 0 : atual + 1;
      e.preventDefault();
      focaveis[proximo].focus();
      return;
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      if (!zoom) ampliar();
      return;
    }
    if (e.key === '-') {
      e.preventDefault();
      if (zoom) reduzir();
      return;
    }
    const setas: Record<string, [number, number] | undefined> = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const seta = setas[e.key];
    if (!seta) return;
    e.preventDefault();
    if (zoom) {
      setPan((p) => limitar(p.x + seta[0] * PASSO_TECLADO, p.y + seta[1] * PASSO_TECLADO));
    } else if (e.key === 'ArrowRight') {
      irPara(indice + 1);
    } else if (e.key === 'ArrowLeft') {
      irPara(indice - 1);
    }
  };

  useEffect(() => {
    const raizAtual = raiz.current;
    const html = document.documentElement;
    const rolagemAnterior = html.style.overflow;
    // A página por baixo não rola enquanto as fotos estão abertas.
    html.style.overflow = 'hidden';
    botaoFechar.current?.focus();
    setPodeTelaCheia(!!document.fullscreenEnabled && typeof raizAtual?.requestFullscreen === 'function');

    const aoTeclar = (e: KeyboardEvent) => teclado.current(e);
    const aoMudarTelaCheia = () => setTelaCheia(document.fullscreenElement === raizAtual);
    const espera = window.setTimeout(() => setAmpla(true), 160);
    document.addEventListener('keydown', aoTeclar);
    document.addEventListener('fullscreenchange', aoMudarTelaCheia);
    return () => {
      window.clearTimeout(espera);
      document.removeEventListener('keydown', aoTeclar);
      document.removeEventListener('fullscreenchange', aoMudarTelaCheia);
      html.style.overflow = rolagemAnterior;
      if (document.fullscreenElement && document.fullscreenElement === raizAtual) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  function aoPressionar(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gesto.current = { x: e.clientX, y: e.clientY, ativo: false, panX: pan.x, panY: pan.y };
    arrastou.current = false;
  }

  function aoMover(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.ativo) {
      // Ampliada, a foto acompanha o arrasto em qualquer direção; no tamanho normal, só o gesto horizontal troca de foto.
      if (zoom ? Math.hypot(dx, dy) < 6 : Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) || total < 2) return;
      g.ativo = true;
      arrastou.current = true;
      setArrastando(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Sem captura, o gesto termina ao sair da área das fotos.
      }
    }
    if (zoom) {
      setPan(limitar(g.panX + dx, g.panY + dy));
      return;
    }
    const noLimite = (dx > 0 && indice === 0) || (dx < 0 && indice === total - 1);
    trilho.current?.style.setProperty('--arrasto', `${Math.round(dx * (noLimite ? 0.25 : 1))}px`);
  }

  function aoSoltar(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return;
    setArrastando(false);
    trilho.current?.style.setProperty('--arrasto', '0px');
    if (!g.ativo || zoom || e.type === 'pointercancel') return;
    const dx = e.clientX - g.x;
    if (dx <= -ARRASTO_TROCA) irPara(indice + 1);
    else if (dx >= ARRASTO_TROCA) irPara(indice - 1);
  }

  return (
    <div ref={raiz} className={styles.visor} role="dialog" aria-modal="true" aria-label={`Fotos de ${nome}`} tabIndex={-1}>
      <div className={styles.visorBarra}>
        {total > 1 ? (
          <p className={styles.visorContador}>
            <span aria-hidden="true">
              {doisDigitos(indice + 1)} / {doisDigitos(total)}
            </span>
          </p>
        ) : null}
        <div className={styles.visorAcoes}>
          <button
            type="button"
            className="icon-btn"
            aria-label={zoom ? 'Reduzir foto' : 'Aproximar foto'}
            onClick={() => (zoom ? reduzir() : ampliar())}
          >
            {zoom ? <IconeReduzir /> : <IconeAmpliar />}
          </button>
          {podeTelaCheia ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}
              onClick={alternarTelaCheia}
            >
              <IconeTelaCheia ativa={telaCheia} />
            </button>
          ) : null}
          <button ref={botaoFechar} type="button" className="icon-btn" aria-label="Fechar fotos" onClick={aoFechar}>
            <CloseIcon />
          </button>
        </div>
      </div>

      <div
        className={styles.visorPalco}
        data-zoom={zoom ? 'sim' : 'nao'}
        data-arrastando={arrastando ? 'sim' : 'nao'}
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
      >
        <div ref={trilho} className={styles.visorTrilho}>
          {fotos.map((f, k) => {
            const d = k - indice;
            const noCentro = d === 0;
            const longe = Math.abs(d) > 1;
            return (
              <div
                key={f.id}
                ref={noCentro ? central : undefined}
                className={styles.visorFigura}
                data-pos={posicaoDe(d)}
                style={{
                  ...variavel('--a', f.prop),
                  ...(noCentro && zoom ? { ...variavel('--px', `${pan.x}px`), ...variavel('--py', `${pan.y}px`) } : {}),
                }}
                inert={longe}
                aria-hidden={longe ? true : undefined}
              >
                <span
                  className={`${styles.visorFoto} quadro-foto`}
                  onClick={
                    noCentro
                      ? (e: ReactMouseEvent<HTMLSpanElement>) => {
                          // Depois de um arrasto, o clique não muda o zoom.
                          if (e.detail > 0 && arrastou.current) return;
                          if (zoom) reduzir();
                          else ampliar({ x: e.clientX, y: e.clientY });
                        }
                      : undefined
                  }
                >
                  <Foto src={f.src} alt={noCentro ? f.alt : ''} sizes={k === 0 && !ampla ? LARGURA_NO_PALCO : LARGURA_AMPLIADA} priority={noCentro} />
                </span>
                {!noCentro && !longe ? (
                  <button
                    type="button"
                    className={styles.visorVizinha}
                    aria-label={d < 0 ? 'Foto anterior' : 'Próxima foto'}
                    onClick={(e) => {
                      if (e.detail > 0 && arrastou.current) return;
                      irPara(k);
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        Foto {indice + 1} de {total}: {foto.alt}
        {zoom ? '. Foto aproximada.' : ''}
      </p>
    </div>
  );
}
