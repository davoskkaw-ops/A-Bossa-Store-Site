// Sacola guardada na conta: é ela que acompanha a pessoa de um navegador para outro.
import type { Order, StoreState, UserAccount } from '@/lib/data/types';
import { type CartLine, linhasValidas, mergeLines, sameLines } from '@/lib/domain/cart';
import { linhasDoPedido } from '@/lib/domain/tentativas';

/** Grava a sacola da conta com o que veio do navegador. Peça que não existe na loja não entra. */
export function guardarSacola(state: StoreState, conta: UserAccount, recebido: unknown, unir: boolean): CartLine[] {
  const linhas = linhasValidas(recebido).filter((l) =>
    state.products.some((p) => p.id === l.productId && p.variants.some((v) => v.sku === l.variantId)),
  );
  conta.cart = linhasValidas(unir ? mergeLines(linhas, conta.cart ?? []) : linhas);
  return conta.cart;
}

/**
 * Compra paga esvazia a sacola da conta, mesmo com a página do pedido fechada. Só se ainda for a desta compra: o que
 * a pessoa escolheu depois fica.
 */
export function esvaziarSacolaPaga(state: StoreState, order: Order): void {
  const conta = state.users.find((u) => u.id === order.customerId);
  if (conta?.cart && sameLines(conta.cart, linhasDoPedido(order))) conta.cart = [];
}
