'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { addLine, linhasValidas, removeLine, setLineQty, totalQty, type CartLine } from '@/lib/domain/cart';
import type { SnapshotProduct } from '@/lib/domain/snapshot';
import { useSacolaDaConta } from './useSacolaDaConta';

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
  /** Chamado antes de "Sair": grava na conta o que falta e deixa a sacola deste navegador pronta para esvaziar. */
  prepararSaida: () => Promise<void>;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  /** Mensagem para anunciar em região ao vivo (sem depender de cor). */
  announcement: string;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ catalog, contaId, children }: { catalog: SnapshotProduct[]; contaId: string | null; children: ReactNode }) {
  const { lines, ready, mudar, prepararSaida } = useSacolaDaConta(contaId);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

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
      mudar((prev) => addLine(prev, productId, variantId, qty, available, product?.priceCents));
      const name = product?.name ?? 'Item';
      setAnnouncement(`${name} adicionado à sacola.`);
      setDrawerOpen(true);
      return true;
    },
    [availableOf, catalog, mudar],
  );

  const setQty = useCallback(
    (productId: string, variantId: string, qty: number) => {
      mudar((prev) => setLineQty(prev, productId, variantId, qty, availableOf(productId, variantId)));
    },
    [availableOf, mudar],
  );

  const remove = useCallback((productId: string, variantId: string) => {
    mudar((prev) => removeLine(prev, productId, variantId));
    setAnnouncement('Item removido da sacola.');
  }, [mudar]);

  const clear = useCallback(() => mudar((prev) => (prev.length ? [] : prev)), [mudar]);
  const replaceLines = useCallback((next: CartLine[]) => mudar(() => linhasValidas(next)), [mudar]);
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
      prepararSaida,
      drawerOpen,
      openDrawer,
      closeDrawer,
      announcement,
    }),
    [lines, catalog, ready, add, setQty, remove, clear, replaceLines, prepararSaida, drawerOpen, openDrawer, closeDrawer, announcement],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart precisa estar dentro de CartProvider');
  return ctx;
}
