// Devolução de dinheiro de um pedido, inteira ou em partes. Funções puras: quem escreve é o serviço.
import type { Order, OrderItem, Refund } from '@/lib/data/types';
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

/** Identificador escrito à mão, como o painel do provedor mostra. Vazio = ausente. */
export function lerIdentificadorDoEstorno(texto: unknown): { ref?: string; erro?: string } {
  const ref = String(texto ?? '').trim();
  if (!ref) return {};
  return /^[\w.:-]{3,64}$/.test(ref) ? { ref } : { erro: 'O identificador tem de 3 a 64 letras, números, pontos ou traços, sem espaços.' };
}

/** Itens que ainda estavam na loja: os de volume já enviado foram embora. Fora daqui, o pedido inteiro saiu ou não (pecaSaiu). */
export function itensQueNaoSairam(o: Pick<Order, 'items' | 'packages'>): OrderItem[] {
  const enviados = new Set((o.packages ?? []).filter((p) => !!p.shippedAt).flatMap((p) => p.skus));
  return o.items.filter((i) => !enviados.has(i.sku));
}

/** Dinheiro de outra tentativa do mesmo pedido que ainda não voltou ao cliente. */
export function temOutroPagamento(o: Pick<Order, 'previousPayments'>): boolean {
  return !!o.previousPayments?.some((t) => t.status === 'aprovado');
}

/** Estorno por inteiro: registra o que ainda não tinha voltado. Chame antes de marcar o pagamento como estornado. */
export function anotarRestante(o: Order, dados: Omit<Refund, 'amountCents'>): void {
  const amountCents = restanteADevolver(o);
  if (amountCents > 0) o.refunds = [...(o.refunds ?? []), { ...dados, amountCents }];
}
