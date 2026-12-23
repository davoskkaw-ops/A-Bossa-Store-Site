'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon } from '@/components/site/Icons';
import { formatBRL } from '@/lib/domain/money';
import { FavoriteButton } from './FavoriteButton';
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
import { swatchFor } from './labels';
import styles from './store.module.css';

type Choice = 'cor' | 'tamanho' | 'volume';
const CHOICE_TEXT: Record<Choice, string> = { cor: 'uma cor', tamanho: 'um tamanho', volume: 'um volume' };

interface ProductBuyProps {
  product: ProductView;
  threshold: number;
  isLoggedIn: boolean;
  favorited: boolean;
  /** Avisa a galeria quando a cor escolhida muda, para sincronizar a foto. */
  onColorChange?: (color: string | undefined) => void;
}

export function ProductBuy({ product, threshold, isLoggedIn, favorited, onColorChange }: ProductBuyProps) {
  const { add, lines } = useCart();
  const [sel, setSel] = useState<Selection>(() => defaultSelection(product));
  const [notice, setNotice] = useState<{ tone: 'ok' | 'erro' | 'alerta'; text: string } | null>(null);
  useEffect(() => {
    // Só a cor interessa à galeria.
    onColorChange?.(sel.color);
  }, [sel.color]);
  const groupRefs: Record<Choice, RefObject<HTMLDivElement | null>> = {
    cor: useRef<HTMLDivElement>(null),
    tamanho: useRef<HTMLDivElement>(null),
    volume: useRef<HTMLDivElement>(null),
  };

  const colors = colorsOf(product);
  const sizes = sizesOf(product, sel.color);
  const volumes = volumesOf(product);
  const variant = findVariant(product, sel);
  const inCart = !!variant && lines.some((l) => l.productId === product.id && l.variantId === variant.sku);

  let stockText = 'Escolha as opções para ver o estoque.';
  if (variant) {
    if (variant.available <= 0) stockText = 'Esgotado nesta combinação.';
    else if (variant.available <= threshold) {
      stockText = `Restam ${variant.available} ${variant.available === 1 ? 'unidade' : 'unidades'}.`;
    } else stockText = 'Em estoque.';
  }

  function pickColor(color: string) {
    // A cor escolhida é a única que a galeria segue: tamanho e volume não mudam a foto.
    const r = selectionAfterColorChange(product, sel, color);
    setSel(r.selection);
    setNotice(r.notice ? { tone: 'alerta', text: r.notice } : null);
  }

  function pickSize(size: string) {
    setSel({ ...sel, size });
    setNotice(null);
  }

  function pickVolume(volume: string) {
    setSel({ ...sel, volume });
    setNotice(null);
  }

  function handleAdd() {
    const missing = missingChoice(product, sel);
    if (missing) {
      setNotice({ tone: 'alerta', text: `Escolha ${CHOICE_TEXT[missing]} para continuar.` });
      groupRefs[missing].current?.focus();
      return;
    }
    if (!variant) {
      setNotice({ tone: 'erro', text: 'Esta combinação não existe. Escolha outra opção.' });
      return;
    }
    if (variant.available <= 0) {
      setNotice({ tone: 'erro', text: 'Esta combinação está esgotada. Escolha outra cor ou tamanho.' });
      return;
    }
    if (add(product.id, variant.sku, 1)) {
      setNotice({ tone: 'ok', text: `${product.name} adicionado à sacola.` });
    } else {
      setNotice({ tone: 'erro', text: 'Não há unidades disponíveis agora.' });
    }
  }

  return (
    <div className={styles.buy}>
      <p className="eyebrow">
        {product.categoryLabel}
        {product.unisex ? ' · Unissex' : ''}
      </p>
      <h1 className={styles.productTitle}>{product.name}</h1>
      <p className={styles.productPrice}>{formatBRL(product.priceCents)}</p>

      {colors.length > 0 ? (
        <fieldset className={styles.optionGroup}>
          <legend className={styles.legend}>Cor{sel.color ? `: ${sel.color}` : ''}</legend>
          <div ref={groupRefs.cor} tabIndex={-1} className={styles.swatches}>
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                className={styles.swatchBtn}
                aria-pressed={sel.color === c}
                onClick={() => pickColor(c)}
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
          <div ref={groupRefs.tamanho} tabIndex={-1} className={styles.sizeRow}>
            {sizes.map((s) => {
              const v = findVariant(product, { ...sel, size: s });
              const out = !v || v.available <= 0;
              return (
                <button
                  key={s}
                  type="button"
                  className={styles.sizeBtn}
                  aria-pressed={sel.size === s}
                  disabled={out}
                  aria-label={out ? `Tamanho ${s}, esgotado` : `Tamanho ${s}`}
                  onClick={() => pickSize(s)}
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
          <div ref={groupRefs.volume} tabIndex={-1} className={styles.sizeRow}>
            {volumes.map((vol) => {
              const v = findVariant(product, { ...sel, volume: vol });
              const out = !v || v.available <= 0;
              return (
                <button
                  key={vol}
                  type="button"
                  className={styles.sizeBtn}
                  aria-pressed={sel.volume === vol}
                  disabled={out}
                  aria-label={out ? `Volume ${vol}, esgotado` : `Volume ${vol}`}
                  onClick={() => pickVolume(vol)}
                >
                  {vol}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <p className={styles.stock} role="status" aria-live="polite">
        {stockText}
      </p>

      <button type="button" className={styles.addBtn} onClick={handleAdd}>
        <BagIcon />
        Adicionar à sacola
      </button>

      {inCart ? <p className="hint">Esta combinação já está na sacola.</p> : null}
      {notice ? (
        <p className={notice.tone === 'erro' ? 'field-error' : 'hint'} role={notice.tone === 'erro' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      ) : null}

      <p>
        <a href="#guia-medidas">Guia de medidas</a>
      </p>

      <FavoriteButton
        productId={product.id}
        initial={favorited}
        isLoggedIn={isLoggedIn}
        nextPath={`/produto/${product.slug}`}
      />
    </div>
  );
}
