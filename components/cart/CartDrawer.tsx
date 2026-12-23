'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useCart } from './CartProvider';
import { ProductArt } from '@/components/ui/ProductArt';
import { formatBRL } from '@/lib/domain/money';
import { lineKey } from '@/lib/domain/cart';

// Sacola lateral: revisão rápida. A versão ampliada fica em /sacola (guia, página 11).
export function CartDrawer() {
  const { lines, catalog, drawerOpen, closeDrawer, setQty, remove, count } = useCart();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDrawer();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  const priced = lines.map((l) => {
    const p = catalog.find((x) => x.id === l.productId);
    const v = p?.variants.find((x) => x.sku === l.variantId);
    return { line: l, product: p, variant: v };
  });
  const subtotal = priced.reduce((acc, x) => acc + (x.product ? x.product.priceCents * x.line.qty : 0), 0);

  return (
    <>
      <div className="drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Sacola">
        <div className="drawer__head row row--between">
          <h2 className="h3" style={{ fontSize: 28 }}>
            Sacola <span className="muted" style={{ fontSize: 16 }}>({count})</span>
          </h2>
          <button ref={closeRef} type="button" className="btn btn--ghost" onClick={closeDrawer}>
            Continuar comprando
          </button>
        </div>
        <div className="drawer__body">
          {lines.length === 0 ? (
            <p className="muted">Sua sacola está vazia.</p>
          ) : (
            priced.map(({ line, product, variant }) => {
              if (!product || !variant) {
                return (
                  <div key={lineKey(line)} className="notice notice--alerta" style={{ margin: '16px 0' }}>
                    Um item não está mais disponível. Remova para seguir.
                    <div style={{ marginTop: 8 }}>
                      <button type="button" className="btn btn--small" onClick={() => remove(line.productId, line.variantId)}>
                        Remover
                      </button>
                    </div>
                  </div>
                );
              }
              const over = line.qty > variant.available;
              return (
                <div key={lineKey(line)} className="cart-line">
                  <div className="cart-line__thumb">
                    <ProductArt art={product.art} alt={product.name} />
                  </div>
                  <div>
                    <div className="row row--between" style={{ alignItems: 'flex-start' }}>
                      <strong style={{ fontFamily: 'var(--serif)', fontWeight: 400, fontSize: 20 }}>{product.name}</strong>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => remove(line.productId, line.variantId)}
                        aria-label={`Remover ${product.name}`}
                      >
                        Remover
                      </button>
                    </div>
                    <p className="muted" style={{ margin: '4px 0 10px', fontSize: 14 }}>
                      {variant.label}
                    </p>
                    <div className="row row--between">
                      <div className="qty" role="group" aria-label={`Quantidade de ${product.name}`}>
                        <button type="button" onClick={() => setQty(line.productId, line.variantId, line.qty - 1)} aria-label="Diminuir">
                          −
                        </button>
                        <span aria-live="polite">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty(line.productId, line.variantId, line.qty + 1)}
                          disabled={line.qty >= variant.available}
                          aria-label="Aumentar"
                        >
                          +
                        </button>
                      </div>
                      <span className="price">{formatBRL(product.priceCents * line.qty)}</span>
                    </div>
                    {over ? (
                      <p className="field-error" role="status" style={{ marginTop: 8 }}>
                        Restam {variant.available} unidade(s) desta variante.
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <div className="drawer__foot">
          <div className="row row--between">
            <span>Subtotal</span>
            <strong className="price">{formatBRL(subtotal)}</strong>
          </div>
          <p className="hint" style={{ margin: 0 }}>Frete e descontos são calculados na revisão.</p>
          <Link href="/sacola" className="btn btn--block" onClick={closeDrawer}>
            Revisar sacola
          </Link>
          <Link href="/checkout" className="btn btn--primary btn--block" onClick={closeDrawer} aria-disabled={lines.length === 0}>
            Finalizar compra
          </Link>
        </div>
      </aside>
    </>
  );
}
