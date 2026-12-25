// Aviso de pagamento (Mercado Pago). Confere a assinatura do corpo bruto antes de qualquer leitura.
// Em modo Mercado Pago o status e o valor vêm da consulta à API, nunca do corpo do aviso.
// Pendência: confirmar no sandbox o formato do cabeçalho de assinatura (x-signature) e os campos da consulta.
import { fetchMercadoPagoPayment, mapMercadoPagoStatus, nomeDaSituacao, parseNotification, toCents } from '@/lib/integrations/mercado-pago-webhook';
import { paymentsMode, simulatedRefundRef } from '@/lib/payments/provider';
import { verifyWebhookSignature } from '@/lib/payments/webhook-signature';
import { contestacaoDoProvedor } from '@/lib/services/contestacao';
import { applyPaymentEvent, recordIntegrationAlert, registrarSituacaoDesconhecida } from '@/lib/services/payments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function reply(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  if (!verifyWebhookSignature(rawBody, request.headers.get('x-signature'), process.env.MERCADO_PAGO_WEBHOOK_SECRET)) {
    await recordIntegrationAlert('Aviso de pagamento recusado: assinatura inválida.', new Date());
    return reply({ error: 'Assinatura inválida.' }, 401);
  }

  const parsed = parseNotification(rawBody);
  if (!parsed.ok) {
    await recordIntegrationAlert('Um aviso de pagamento chegou ilegível ou incompleto e não foi aplicado.', new Date());
    return reply({ error: parsed.error }, 400);
  }
  const notification = parsed.value;
  if (notification.type !== 'payment') return reply({ received: true, ignored: true }, 200);

  let status: string | undefined;
  let orderId: string | undefined;
  let amountCents: number | undefined;
  let refundRef: string | undefined;

  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (paymentsMode(process.env) === 'mercado_pago' && token) {
    // Não confia no corpo: consulta o pagamento na API e usa status, valor e moeda consultados.
    try {
      const payment = await fetchMercadoPagoPayment(notification.paymentId, token);
      if (payment.currencyId !== 'BRL') {
        await recordIntegrationAlert(`O pagamento ${notification.paymentId} não foi feito em reais e não foi aplicado ao pedido. Confira no painel do provedor.`, new Date());
        return reply({ error: 'Moeda divergente do pedido.' }, 422);
      }
      status = payment.status;
      orderId = payment.orderId;
      amountCents = payment.transactionAmountCents;
      refundRef = payment.refundId;
    } catch {
      // 502 faz o provedor reenviar o aviso mais tarde.
      await recordIntegrationAlert(`Não foi possível consultar o pagamento ${notification.paymentId} no provedor. Ele vai avisar de novo.`, new Date());
      return reply({ error: 'Não foi possível consultar o pagamento agora.' }, 502);
    }
  } else {
    // Modo simulado: o corpo traz status e valor de teste.
    status = notification.bodyStatus;
    orderId = notification.bodyOrderId;
    amountCents = notification.bodyAmount !== undefined ? toCents(notification.bodyAmount) : undefined;
    refundRef = notification.bodyRefundId ?? simulatedRefundRef();
  }

  const mapped = mapMercadoPagoStatus(status);
  if (!mapped) return reply({ received: true, ignored: true }, 200);

  const aviso = { eventId: `mp:${notification.eventId}`, orderId, providerRef: notification.paymentId, amountCents };
  if (mapped === 'desconhecido') {
    await registrarSituacaoDesconhecida(aviso, nomeDaSituacao(status), new Date());
    return reply({ received: true, ignored: true }, 200);
  }
  const outcome =
    mapped === 'contestado'
      ? await contestacaoDoProvedor(aviso, new Date())
      : await applyPaymentEvent(mapped === 'cancelado' ? { ...aviso, status: 'expirado', cancelada: true } : { ...aviso, status: mapped, refundRef }, new Date());
  if (!outcome.ok) {
    await recordIntegrationAlert(`O provedor avisou o pagamento ${notification.paymentId}, mas nenhum pedido da loja corresponde a ele. Confira no painel do provedor.`, new Date());
    return reply({ error: outcome.error }, 404);
  }
  return reply({ received: true, duplicate: outcome.duplicate, note: outcome.note }, 200);
}
