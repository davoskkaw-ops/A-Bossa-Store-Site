// Adaptador de pagamento. Sem MERCADO_PAGO_ACCESS_TOKEN roda em simulação, claramente marcada.
// Dados de cartão nunca passam por este servidor: o cartão usa o componente seguro do provedor.
import { randomBytes } from 'node:crypto';

export interface PixChargeInput {
  orderId: string;
  orderNumber: number;
  amountCents: number;
  payerEmail: string;
  expiresAt: Date;
  idempotencyKey: string;
}

export interface PixCharge {
  providerRef: string;
  copyPaste: string;
  expiresAt: string;
  simulated: boolean;
}

export function paymentsMode(env: NodeJS.ProcessEnv): 'simulado' | 'mercado_pago' {
  return env.MERCADO_PAGO_ACCESS_TOKEN ? 'mercado_pago' : 'simulado';
}

export async function createPixCharge(input: PixChargeInput, env: NodeJS.ProcessEnv = process.env): Promise<PixCharge> {
  if (paymentsMode(env) === 'simulado') {
    const ref = `sim-${input.orderNumber}-${randomBytes(3).toString('hex')}`;
    return {
      providerRef: ref,
      copyPaste: `SIMULADO-PIX-BOSSA-${input.orderNumber}-${input.amountCents}`,
      expiresAt: input.expiresAt.toISOString(),
      simulated: true,
    };
  }
  // Chamada real à API do Mercado Pago. NÃO TESTADA contra a API real: validar no sandbox antes de produção.
  const res = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.MERCADO_PAGO_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': input.idempotencyKey,
    },
    body: JSON.stringify({
      transaction_amount: input.amountCents / 100,
      description: `Pedido Bossa #${input.orderNumber}`,
      payment_method_id: 'pix',
      payer: { email: input.payerEmail },
      external_reference: input.orderId,
      date_of_expiration: input.expiresAt.toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Mercado Pago recusou a criação do Pix (${res.status}).`);
  const data = (await res.json()) as {
    id: number | string;
    point_of_interaction?: { transaction_data?: { qr_code?: string } };
  };
  return {
    providerRef: String(data.id),
    copyPaste: data.point_of_interaction?.transaction_data?.qr_code ?? '',
    expiresAt: input.expiresAt.toISOString(),
    simulated: false,
  };
}
