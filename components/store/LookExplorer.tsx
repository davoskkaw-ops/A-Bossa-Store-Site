'use client';

// Look interativo: números sobre a foto abrem "Neste look" com somente aquela peça.
// Cada número é um botão nomeado. Peças não selecionadas aparecem com "+" quando há uma seleção aberta.
import { useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon } from '@/components/site/Icons';
import { ProductArt } from '@/components/ui/ProductArt';
import { formatBRL } from '@/lib/domain/money';
import type { ArtKind } from '@/lib/data/types';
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
  product: ProductView;
}

export interface LookView {
  id: string;
  title: string;
  alt: string;
  art: ArtKind;
  hotspots: LookHotspotView[];
}

const CHOICE_TEXT = { cor: 'uma cor', tamanho: 'um tamanho', volume: 'um volume' } as const;

export function LookExplorer({ looks }: { looks: LookView[] }) {
  const { lines, add, remove } = useCart();
  const [lookIndex, setLookIndex] = useState(0);
  const [openN, setOpenN] = useState<number | null>(null);
  const [selections, setSelections] = useState<Record<string, Selection>>({});
  const [notice, setNotice] = useState<{ tone: 'ok' | 'erro' | 'alerta'; text: string } | null>(null);

  const look = looks[lookIndex] ?? looks[0];
  const keyOf = (n: number) => `${look.id}:${n}`;
  const open = look.hotspots.find((h) => h.n === openN) ?? null;
  const sel: Selection = open ? selections[keyOf(open.n)] ?? defaultSelection(open.product) : {};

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

  return (
    <div className={styles.look}>
      {looks.length > 1 ? (
        <div className="chips" role="group" aria-label="Escolher look">
          {looks.map((l, i) => (
            <button
              key={l.id}
              type="button"
              className="chip"
              aria-pressed={i === lookIndex}
              onClick={() => {
                setLookIndex(i);
                setOpenN(null);
                setNotice(null);
              }}
            >
              {l.title}
            </button>
          ))}
        </div>
      ) : null}

      <div className={styles.lookGrid}>
        <div className={styles.lookStage}>
          <ProductArt art={look.art} alt={look.alt} className={styles.lookImage} />
          {look.hotspots.map((h) => {
            const selected = openN === h.n;
            const label = selected || openN === null ? h.n : '+';
            return (
              <button
                key={h.n}
                type="button"
                className={`${styles.hotspot} ${selected ? styles.hotspotOn : ''}`}
                style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%` }}
                aria-pressed={selected}
                aria-label={`Peça ${h.n}: ${h.product.name}${selected ? ', selecionada' : ''}`}
                onClick={() => openHotspot(h.n)}
              >
                <span aria-hidden="true">{label}</span>
              </button>
            );
          })}
        </div>

        <section className={styles.lookPanel} aria-labelledby="neste-look">
          <h3 id="neste-look" className="h3">
            Neste look
          </h3>

          {!open ? (
            <p className="muted">Toque em um número na foto para ver a peça e escolher cor e tamanho.</p>
          ) : (
            <div className={styles.lookItem}>
              <div className={styles.lookItemMedia}>
                <ProductArt art={open.product.images[0]?.art ?? 'acessorio'} alt={open.product.name} />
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
          )}

          {notice ? (
            <p className={notice.tone === 'erro' ? 'field-error' : 'hint'} role={notice.tone === 'erro' ? 'alert' : 'status'}>
              {notice.text}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
