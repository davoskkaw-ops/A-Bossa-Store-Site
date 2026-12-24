// Contestação de cobrança: o comprador reclamou no banco ou no provedor. Funções puras; quem escreve é o serviço.
import type { Dispute, Order } from '@/lib/data/types';
import { restanteADevolver } from './reembolso';
import { pecaSaiu } from './retirada';

export const RESULTADO_CONTESTACAO: Record<NonNullable<Dispute['closed']>['result'], string> = {
  ganhou: 'A loja ganhou',
  perdeu: 'A loja perdeu',
};

export function contestacaoAberta(o: Pick<Order, 'disputes'>): Dispute | undefined {
  return o.disputes?.find((d) => !d.closed);
}

/** A peça que ainda está na loja espera o resultado, a menos que a gestão tenha liberado. */
export function expedicaoRetida(o: Pick<Order, 'disputes' | 'fulfillment' | 'pickup'>): boolean {
  const aberta = contestacaoAberta(o);
  return !!aberta && !aberta.release && o.fulfillment !== 'cancelado' && !pecaSaiu(o);
}

/** Quanto a gestão ainda pode devolver: o valor em disputa espera o resultado, para não voltar duas vezes. */
export function devolvivelAgora(o: Pick<Order, 'disputes' | 'totalCents' | 'refunds' | 'payment' | 'received'>): number {
  return Math.max(0, restanteADevolver(o) - (contestacaoAberta(o)?.amountCents ?? 0));
}
