'use server';

// Simulação de pagamento para o checkout (somente prévia). Usada pelo storefront.
// Só funciona em modo simulado, fora de produção (ou com BOSSA_PREVIEW=1), e só para o próprio cliente logado.
import { requireUser } from '@/lib/auth/session';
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
  const user = await requireUser('/conta/pedidos');
  // Lê só o dono e o total do pedido. Não expõe mais nada do pedido.
  const order = await read((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    return o ? { customerId: o.customerId, totalCents: o.totalCents } : null;
  });
  if (!order || order.customerId !== user.id) return { ok: false, error: 'Pedido não encontrado.' };

  const outcome = await applyPaymentEvent(
    { eventId: `sim-${orderId}-${Date.now()}`, orderId, status, amountCents: order.totalCents },
    new Date(),
  );
  if (!outcome.ok) return { ok: false, error: outcome.error };
  return { ok: true, note: outcome.note };
}
