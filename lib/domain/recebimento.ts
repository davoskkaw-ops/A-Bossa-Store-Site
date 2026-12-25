// Pagamento recebido com valor diferente do total do pedido. Funções puras: quem escreve é o serviço.
import type { Order, ReceivedPayment } from '@/lib/data/types';
import { formatBRL } from './money';

/** Dinheiro que entrou com outro valor e ainda espera a decisão da gestão. */
export function recebimentoEmAberto(o: Pick<Order, 'received'>): ReceivedPayment | undefined {
  return o.received?.decision ? undefined : o.received;
}

/** Quanto o cliente de fato pagou: o total do pedido, salvo quando entrou outro valor. */
export function valorPago(o: Pick<Order, 'totalCents' | 'received'>): number {
  return o.received?.amountCents ?? o.totalCents;
}

/** A frase que a pessoa lê no pedido e na conta enquanto a loja não decide. */
export function fraseDoRecebimento(recebidoCents: number, totalCents: number): string {
  return `Recebemos ${formatBRL(recebidoCents)}, diferente do total de ${formatBRL(totalCents)}. A loja está conferindo e fala com você.`;
}

/** O que acontece depois da conferência: aparece no lugar das ações que esperam a decisão da loja. */
export const DEPOIS_DA_CONFERENCIA =
  'Se o valor for aceito, o pedido segue para a separação. Se não for, devolvemos o que recebemos e encerramos o pedido.';
