// Devolução de dinheiro de um pedido, inteira ou em partes. Funções puras: quem escreve é o serviço.
import type { Order, Refund } from '@/lib/data/types';
import { valorPago } from './recebimento';

type PedidoComValor = Pick<Order, 'totalCents' | 'refunds' | 'received'> & { payment: Pick<Order['payment'], 'status'> };

/** Quanto já voltou ao cliente. Pedido estornado antes de existir o registro por valor conta por inteiro. */
export function totalDevolvido(o: PedidoComValor): number {
  if (o.payment.status === 'estornado') return valorPago(o);
  return (o.refunds ?? []).reduce((soma, r) => soma + r.amountCents, 0);
}

export function restanteADevolver(o: PedidoComValor): number {
  return Math.max(0, valorPago(o) - totalDevolvido(o));
}

/** Estorno por inteiro: registra o que ainda não tinha voltado. Chame antes de marcar o pagamento como estornado. */
export function anotarRestante(o: Order, dados: Omit<Refund, 'amountCents'>): void {
  const amountCents = restanteADevolver(o);
  if (amountCents > 0) o.refunds = [...(o.refunds ?? []), { ...dados, amountCents }];
}
