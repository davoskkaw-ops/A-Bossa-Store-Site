'use client';

// Look interativo: um look grande com vizinhos menores e desfocados. Arrastar na horizontal (ou setas)
// troca o look. Números sobre a foto abrem "Neste look" com somente aquela peça. Cada número é um botão nomeado.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon } from '@/components/site/Icons';
import { ProductArt } from '@/components/ui/ProductArt';
import { formatBRL } from '@/lib/domain/money';
import { enquadramentoDaTela, pontoNoPalco, transformDoEnquadramento } from '@/lib/domain/framing';
import type { ArtKind, Enquadramento } from '@/lib/data/types';
import { swatchFor } from './labels';
import {
  colorsOf,
  defaultSelection,
  findVariant,
  missingChoice,
  selectionAfterColorChange,
  sizesOf,
  volumesOf,
  type ProductView,
  type Selection,
} from './product-options';
import styles from './store.module.css';

export interface LookHotspotView {
  n: number;
  x: number;
  y: number;
  /** Posição para celular, quando a foto é enquadrada de outra forma. */
  mobile?: { x: number; y: number };
  product: ProductView;
}

export interface LookView {
  id: string;
  title: string;
  alt: string;
  art: ArtKind;
  src?: string;
  /** Enquadramento da foto no computador e no celular (22.10). Ausente = original. */
  frame?: Enquadramento;
  frameMobile?: Enquadramento;
  hotspots: LookHotspotView[];
}

const CHOICE_TEXT = { cor: 'uma cor', tamanho: 'um tamanho', volume: 'um volume' } as const;
/** Distância (px) do arrasto que troca de look. */
const SWIPE_PX = 60;
/** Passo entre looks, em % da largura do próprio palco (palco de 74% + 6% de espaço). */
const STEP_PCT = 108;

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 899px)');
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return narrow;
}

export function LookExplorer({ looks }: { looks: LookView[] }) {
  const { lines, add, remove } = useCart();
  const [lookIndex, setLookIndex] = useState(0);
  const [openN, setOpenN] = useState<number | null>(null);
  /** Celular: painel inferior expansível por botão (HOM-27). No computador o painel fica sempre aberto. */
  const [painelAberto, setPainelAberto] = useState(false);
  const [selections, setSelections] = useState<Record<string, Selection>>({});
  const [notice, setNotice] = useState<{ tone: 'ok' | 'erro' | 'alerta'; text: string } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const narrow = useNarrow();
  const start = useRef<number | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('bossa.look');
      if (!raw) return;
      const saved = JSON.parse(raw) as { lookIndex?: number; openN?: number | null; selections?: Record<string, Selection> };
      if (typeof saved.lookIndex === 'number') setLookIndex(saved.lookIndex);
      if (saved.openN !== undefined) setOpenN(saved.openN);
      if (saved.selections) setSelections(saved.selections);
    } catch {
      /* sessão sem armazenamento */
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('bossa.look', JSON.stringify({ lookIndex, openN, selections }));
    } catch {
      /* sessão sem armazenamento */
    }
  }, [lookIndex, openN, selections]);

  const look = looks[lookIndex] ?? looks[0];
  const keyOf = (n: number) => `${look.id}:${n}`;
  const open = look.hotspots.find((h) => h.n === openN) ?? null;
  const sel: Selection = open ? selections[keyOf(open.n)] ?? defaultSelection(open.product) : {};

  /** Posição do número no palco: coordenada da imagem depois do enquadramento desta tela. */
  const posicaoDo = (h: LookHotspotView, celular: boolean, enq: Enquadramento) =>
    pontoNoPalco(celular && h.mobile ? h.mobile : { x: h.x, y: h.y }, enq);

  function goToLook(i: number) {
    if (i < 0 || i >= looks.length || i === lookIndex) return;
    setLookIndex(i);
    // Ao trocar de look, a seleção temporária do look anterior sai; a sacola continua como está.
    setSelections({});
    setOpenN(null);
    setNotice(null);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    start.current = e.clientX;
    moved.current = false;
    setDragging(true);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (start.current === null) return;
    const dx = e.clientX - start.current;
    if (Math.abs(dx) > 6) moved.current = true;
    setDragX(dx);
  }

  function onPointerEnd() {
    if (start.current === null) return;
    const dx = dragX;
    start.current = null;
    setDragging(false);
    setDragX(0);
    if (dx <= -SWIPE_PX) goToLook(lookIndex + 1);
    else if (dx >= SWIPE_PX) goToLook(lookIndex - 1);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight') goToLook(lookIndex + 1);
    if (e.key === 'ArrowLeft') goToLook(lookIndex - 1);
  }

  function openHotspot(n: number) {
    setNotice(null);
    if (openN === n) {
      setOpenN(null);
      return;
    }
    const h = look.hotspots.find((x) => x.n === n);
    if (h && !selections[keyOf(n)]) {
      setSelections((prev) => ({ ...prev, [keyOf(n)]: defaultSelection(h.product) }));
    }
    setOpenN(n);
    setPainelAberto(true);
  }

  function update(n: number, next: Selection) {
    setSelections((prev) => ({ ...prev, [keyOf(n)]: next }));
  }

  function chooseColor(color: string) {
    if (!open) return;
    const r = selectionAfterColorChange(open.product, sel, color);
    update(open.n, r.selection);
    setNotice(r.notice ? { tone: 'alerta', text: r.notice } : null);
  }

  function chooseSize(size: string) {
    if (!open) return;
    update(open.n, { ...sel, size });
    setNotice(null);
  }

  function chooseVolume(volume: string) {
    if (!open) return;
    update(open.n, { ...sel, volume });
    setNotice(null);
  }

  function addToBag() {
    if (!open) return;
    const missing = missingChoice(open.product, sel);
    if (missing) {
      setNotice({ tone: 'alerta', text: `Escolha ${CHOICE_TEXT[missing]} para adicionar.` });
      return;
    }
    const variant = findVariant(open.product, sel);
    if (!variant || variant.available <= 0) {
      setNotice({ tone: 'erro', text: 'Esta combinação está esgotada. Escolha outra cor ou tamanho.' });
      return;
    }
    if (add(open.product.id, variant.sku, 1)) {
      setNotice({ tone: 'ok', text: `${open.product.name} adicionado à sacola.` });
    } else {
      setNotice({ tone: 'erro', text: 'Não há unidades disponíveis agora.' });
    }
  }

  function removeFromBag() {
    if (!open) return;
    const variant = findVariant(open.product, sel);
    if (!variant) return;
    remove(open.product.id, variant.sku);
    setNotice({ tone: 'ok', text: `${open.product.name} retirado da sacola.` });
  }

  const colors = open ? colorsOf(open.product) : [];
  const sizes = open ? sizesOf(open.product, sel.color) : [];
  const volumes = open ? volumesOf(open.product) : [];
  const variant = open ? findVariant(open.product, sel) : undefined;
  const inCart = !!open && !!variant && lines.some((l) => l.productId === open.product.id && l.variantId === variant.sku);

  // Foco do modelo: quando uma peça abre, a foto desloca-se suavemente na direção do número tocado.
  const focusPoint = open ? posicaoDo(open, narrow, enquadramentoDaTela(look, narrow)) : null;
  const focusX = focusPoint ? (50 - focusPoint.x * 100) * 0.3 : 0;
  const focusY = focusPoint ? (50 - focusPoint.y * 100) * 0.2 : 0;

  function slideStyle(i: number): CSSProperties {
    const d = i - lookIndex;
    const current = d === 0;
    const offset = `${d * STEP_PCT + (current ? focusX : 0)}%`;
    const drag = dragging && current ? `${dragX}px` : '0px';
    return {
      transform: `translate(calc(${offset} + ${drag}), ${current ? `${focusY}%` : '0%'}) scale(${current && open ? 1.04 : 1})`,
      opacity: current ? 1 : Math.abs(d) === 1 ? 0.5 : 0,
      filter: current ? 'none' : 'blur(2px)',
      transition: dragging ? 'none' : undefined,
      zIndex: current ? 2 : 1,
      pointerEvents: current ? 'auto' : 'none',
    };
  }

  return (
    <div className={styles.look}>
      {looks.length > 1 ? (
        <div className="chips" role="group" aria-label="Escolher look">
          {looks.map((l, i) => (
            <button key={l.id} type="button" className="chip" aria-pressed={i === lookIndex} onClick={() => goToLook(i)}>
              {l.title}
            </button>
          ))}
        </div>
      ) : null}

      {/* Na chegada o palco ocupa a largura toda e o painel fica fechado (guia, página 7). */}
      <div className={`${styles.lookGrid} ${!narrow && openN === null ? styles.lookGridFechado : ''}`}>
        <div
          className={styles.lookStage}
          role="region"
          aria-roledescription="carrossel"
          aria-label="Looks"
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onPointerLeave={onPointerEnd}
        >
          {looks.map((l, i) => {
            const isCurrent = i === lookIndex;
            return (
              <div key={l.id} className={styles.lookSlide} style={slideStyle(i)} aria-hidden={isCurrent ? undefined : true}>
                <div className={styles.lookImage} style={{ transform: transformDoEnquadramento(enquadramentoDaTela(l, narrow)) }}>
                  {l.src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={l.src} alt={isCurrent ? l.alt : ''} width={1200} height={1600} />
                  ) : (
                    <ProductArt art={l.art} alt={isCurrent ? l.alt : ''} />
                  )}
                </div>
                {isCurrent
                  ? look.hotspots.map((h) => {
                      const selected = openN === h.n;
                      const label = h.n;
                      const pos = posicaoDo(h, narrow, enquadramentoDaTela(look, narrow));
                      return (
                        <button
                          key={h.n}
                          type="button"
                          className={`${styles.hotspot} ${selected ? styles.hotspotOn : ''}`}
                          style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, ['--i' as string]: h.n - 1 }}
                          aria-pressed={selected}
                          aria-label={`Peça ${h.n}: ${h.product.name}${selected ? ', selecionada' : ''}`}
                          onClick={(e) => {
                            // Arrasto descarta só o clique de ponteiro (detail > 0). Enter/Espaço (detail 0) sempre abrem.
                            if (e.detail > 0 && moved.current) return;
                            openHotspot(h.n);
                          }}
                        >
                          <span aria-hidden="true">{label}</span>
                        </button>
                      );
                    })
                  : null}
              </div>
            );
          })}
        </div>

        <section className={styles.lookPanel} aria-labelledby="neste-look" data-expandido={painelAberto ? 'true' : 'false'}>
          <div className={styles.lookPanelHead}>
            <h3 id="neste-look" className="h3">
              Neste look
            </h3>
            <button
              type="button"
              className={styles.sheetToggle}
              aria-expanded={painelAberto}
              aria-controls="look-painel-corpo"
              onClick={() => setPainelAberto((v) => !v)}
            >
              {painelAberto ? 'Recolher painel' : open ? `Ver peça ${open.n}` : 'Abrir painel'}
            </button>
          </div>

          <div id="look-painel-corpo" className={styles.lookPanelBody}>
            {/* Lista das peças do look: a aberta mostra cor, tamanho e compra; as outras ficam recolhidas com "+". */}
            <ol className={styles.lookLista}>
              {look.hotspots.map((h) => {
                const aberta = openN === h.n;
                return (
                  <li key={h.n}>
                    <button
                      type="button"
                      className={styles.lookLinha}
                      aria-expanded={aberta}
                      onClick={() => openHotspot(h.n)}
                    >
                      <span className={styles.lookLinhaNum} aria-hidden="true">
                        {h.n}
                      </span>
                      <span className={styles.lookLinhaNome}>{h.product.name}</span>
                      <span className="price">{formatBRL(h.product.priceCents)}</span>
                      <span className={styles.lookLinhaSinal} aria-hidden="true">
                        {aberta ? '−' : '+'}
                      </span>
                    </button>
                    {aberta && open ? (
              <div className={styles.lookItem}>
                <div className={styles.lookItemMedia}>
                  <ProductArt
                    art={open.product.images[0]?.art ?? 'acessorio'}
                    alt={open.product.name}
                    src={open.product.images[0]?.src}
                  />
                </div>
                <div className={styles.lookItemBody}>
                  <p className="eyebrow">Peça {open.n}</p>
                  <p className={styles.lookItemName}>{open.product.name}</p>
                  <p className="price">{formatBRL(open.product.priceCents)}</p>

                  {colors.length > 0 ? (
                    <fieldset className={styles.optionGroup}>
                      <legend className={styles.legend}>Cor{sel.color ? `: ${sel.color}` : ''}</legend>
                      <div className={styles.swatches}>
                        {colors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={styles.swatchBtn}
                            aria-pressed={sel.color === c}
                            onClick={() => chooseColor(c)}
                          >
                            <span className={styles.swatchDot} style={{ background: swatchFor(c) }} aria-hidden="true" />
                            <span>{c}</span>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}

                  {sizes.length > 0 ? (
                    <fieldset className={styles.optionGroup}>
                      <legend className={styles.legend}>Tamanho{sel.size ? `: ${sel.size}` : ''}</legend>
                      <div className={styles.sizeRow}>
                        {sizes.map((s) => {
                          const v = findVariant(open.product, { ...sel, size: s });
                          const out = !v || v.available <= 0;
                          return (
                            <button
                              key={s}
                              type="button"
                              className={styles.sizeBtn}
                              aria-pressed={sel.size === s}
                              disabled={out}
                              aria-label={out ? `Tamanho ${s}, esgotado` : `Tamanho ${s}`}
                              onClick={() => chooseSize(s)}
                            >
                              {s}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  ) : null}

                  {volumes.length > 0 ? (
                    <fieldset className={styles.optionGroup}>
                      <legend className={styles.legend}>Volume{sel.volume ? `: ${sel.volume}` : ''}</legend>
                      <div className={styles.sizeRow}>
                        {volumes.map((vol) => {
                          const v = findVariant(open.product, { ...sel, volume: vol });
                          const out = !v || v.available <= 0;
                          return (
                            <button
                              key={vol}
                              type="button"
                              className={styles.sizeBtn}
                              aria-pressed={sel.volume === vol}
                              disabled={out}
                              aria-label={out ? `Volume ${vol}, esgotado` : `Volume ${vol}`}
                              onClick={() => chooseVolume(vol)}
                            >
                              {vol}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  ) : null}

                  {inCart ? (
                    <button type="button" className="btn btn--block" onClick={removeFromBag}>
                      Retirar da sacola
                    </button>
                  ) : (
                    <button type="button" className={styles.addBtn} onClick={addToBag}>
                      <BagIcon />
                      Adicionar à sacola
                    </button>
                  )}

                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setOpenN(null)}>
                    Fechar peça
                  </button>
                </div>
              </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>

            {notice ? (
              <p className={notice.tone === 'erro' ? 'field-error' : 'hint'} role={notice.tone === 'erro' ? 'alert' : 'status'}>
                {notice.text}
              </p>
            ) : null}
            <p className="price">
              Total selecionado:{' '}
              {formatBRL(
                look.hotspots.reduce((acc, h) => {
                  const variant = findVariant(h.product, selections[keyOf(h.n)] ?? {});
                  const inBag = variant && lines.some((l) => l.productId === h.product.id && l.variantId === variant.sku);
                  return inBag ? acc + h.product.priceCents : acc;
                }, 0),
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
