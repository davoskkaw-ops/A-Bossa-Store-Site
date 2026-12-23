'use server';

// Simulação de pagamento para o checkout (somente prévia). Usada pelo storefront.
// Só funciona em modo simulado, fora de produção (ou com BOSSA_PREVIEW=1), e só para o próprio cliente logado.
import { cookies } from 'next/headers';
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { canSimulatePayment } from '@/lib/integrations/payment-preview';
import { applyPaymentEvent } from '@/lib/services/payments';

export type SimulatedPaymentStatus = 'aprovado' | 'recusado' | 'expirado';

const ALLOWED: readonly SimulatedPaymentStatus[] = ['aprovado', 'recusado', 'expirado'];

export type SimulacaoResult = { ok: true; note: string } | { ok: false; error: string };

export async function simularPagamento(orderId: string, status: SimulatedPaymentStatus): Promise<SimulacaoResult> {
  if (!canSimulatePayment(process.env)) {
    return { ok: false, error: 'Simulação de pagamento indisponível neste ambiente.' };
  }
  if (typeof orderId !== 'string' || !orderId || !ALLOWED.includes(status)) {
    return { ok: false, error: 'Pedido ou status inválido para a simulação.' };
  }
  const user = await getSessionUser();
  const jar = await cookies();
  const guestId = jar.get('bossa_guest_id')?.value;
  const guestToken = jar.get('bossa_guest_token')?.value;
  const order = await read((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    return o ? { customerId: o.customerId, guestToken: o.guestToken, totalCents: o.totalCents } : null;
  });
  const owns = !!order && ((user && order.customerId === user.id) || (!!guestId && order.customerId === guestId && order.guestToken === guestToken));
  if (!owns) return { ok: false, error: 'Pedido não encontrado.' };

  const outcome = await applyPaymentEvent(
    { eventId: `sim-${orderId}-${Date.now()}`, orderId, status, amountCents: order.totalCents },
    new Date(),
  );
  if (!outcome.ok) return { ok: false, error: outcome.error };
  return { ok: true, note: outcome.note };
}
