'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { addLine, removeLine, setLineQty, totalQty, type CartLine } from '@/lib/domain/cart';
import type { SnapshotProduct } from '@/lib/domain/snapshot';

const STORAGE_KEY = 'bossa.sacola.v1';

interface CartContextValue {
  lines: CartLine[];
  catalog: SnapshotProduct[];
  count: number;
  ready: boolean;
  /** Adiciona uma variante. Retorna false quando não há estoque disponível. */
  add: (productId: string, variantId: string, qty?: number) => boolean;
  setQty: (productId: string, variantId: string, qty: number) => void;
  remove: (productId: string, variantId: string) => void;
  clear: () => void;
  replaceLines: (lines: CartLine[]) => void;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  /** Mensagem para anunciar em região ao vivo (sem depender de cor). */
  announcement: string;
}

const CartContext = createContext<CartContextValue | null>(null);

function sanitize(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (l): l is CartLine =>
        !!l && typeof l.productId === 'string' && typeof l.variantId === 'string' && Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 10,
    )
    .slice(0, 50);
}

export function CartProvider({ catalog, children }: { catalog: SnapshotProduct[]; children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      setLines(raw ? sanitize(JSON.parse(raw)) : []);
    } catch {
      setLines([]);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      /* armazenamento cheio ou bloqueado: a sacola segue na sessão */
    }
  }, [lines, ready]);

  const availableOf = useCallback(
    (productId: string, variantId: string) => {
      const p = catalog.find((x) => x.id === productId);
      return p?.variants.find((v) => v.sku === variantId)?.available ?? 0;
    },
    [catalog],
  );

  const add = useCallback(
    (productId: string, variantId: string, qty = 1) => {
      const available = availableOf(productId, variantId);
      if (available <= 0) {
        setAnnouncement('Esta variante está esgotada.');
        return false;
      }
      const product = catalog.find((x) => x.id === productId);
      setLines((prev) => addLine(prev, productId, variantId, qty, available, product?.priceCents));
      const name = product?.name ?? 'Item';
      setAnnouncement(`${name} adicionado à sacola.`);
      setDrawerOpen(true);
      return true;
    },
    [availableOf, catalog],
  );

  const setQty = useCallback(
    (productId: string, variantId: string, qty: number) => {
      setLines((prev) => setLineQty(prev, productId, variantId, qty, availableOf(productId, variantId)));
    },
    [availableOf],
  );

  const remove = useCallback((productId: string, variantId: string) => {
    setLines((prev) => removeLine(prev, productId, variantId));
    setAnnouncement('Item removido da sacola.');
  }, []);

  const clear = useCallback(() => setLines([]), []);
  const replaceLines = useCallback((next: CartLine[]) => setLines(sanitize(next)), []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      catalog,
      count: totalQty(lines),
      ready,
      add,
      setQty,
      remove,
      clear,
      replaceLines,
      drawerOpen,
      openDrawer,
      closeDrawer,
      announcement,
    }),
    [lines, catalog, ready, add, setQty, remove, clear, replaceLines, drawerOpen, openDrawer, closeDrawer, announcement],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart precisa estar dentro de CartProvider');
  return ctx;
}
