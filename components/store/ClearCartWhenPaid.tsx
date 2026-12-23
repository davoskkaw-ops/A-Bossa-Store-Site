'use client';

// A sacola só é esvaziada depois que o Pix é confirmado. Antes disso ela continua disponível para nova tentativa.
import { useEffect } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { clearCheckoutDraft } from './checkout-draft';

export function ClearCartWhenPaid({ paid }: { paid: boolean }) {
  const { clear } = useCart();
  useEffect(() => {
    if (!paid) return;
    clear();
    clearCheckoutDraft();
  }, [paid, clear]);
  return null;
}
