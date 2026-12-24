'use client';

// A sacola só é esvaziada depois que o pagamento é confirmado, e só se ainda for a desta compra: rever um pedido
// antigo ou pagar de novo um pedido não apaga o que a pessoa escolheu depois.
import { useEffect } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { sameLines, type CartLine } from '@/lib/domain/cart';
import { clearCheckoutDraft } from './checkout-draft';

export function ClearCartWhenPaid({ paid, linhas }: { paid: boolean; linhas: CartLine[] }) {
  const { lines, ready, clear } = useCart();
  useEffect(() => {
    if (!paid || !ready || !sameLines(lines, linhas)) return;
    clear();
    clearCheckoutDraft();
  }, [paid, ready, lines, linhas, clear]);
  return null;
}
