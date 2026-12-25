// Adaptador de pagamento. Sem MERCADO_PAGO_ACCESS_TOKEN roda em simulação, claramente marcada.
// Dados de cartão nunca passam por este servidor: o cartão usa o componente seguro do provedor.
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';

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
  /** Imagem do QR Code em data URL (PNG). Vazia quando o provedor não devolve o QR. */
  qrCodeImage?: string;
  expiresAt: string;
  simulated: boolean;
}

export function paymentsMode(env: NodeJS.ProcessEnv): 'simulado' | 'mercado_pago' {
  return env.MERCADO_PAGO_ACCESS_TOKEN ? 'mercado_pago' : 'simulado';
}

export async function createPixCharge(input: PixChargeInput, env: NodeJS.ProcessEnv = process.env): Promise<PixCharge> {
  if (paymentsMode(env) === 'simulado') {
    const ref = `sim-${input.orderNumber}-${randomBytes(3).toString('hex')}`;
    const copyPaste = `SIMULADO-PIX-BOSSA-${input.orderNumber}-${input.amountCents}`;
    // QR gerado localmente a partir do código copia e cola: nenhum serviço externo é chamado.
    const qrCodeImage = await QRCode.toDataURL(copyPaste, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
    return {
      providerRef: ref,
      copyPaste,
      qrCodeImage,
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
    point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
  };
  const txData = data.point_of_interaction?.transaction_data;
  return {
    providerRef: String(data.id),
    copyPaste: txData?.qr_code ?? '',
    qrCodeImage: txData?.qr_code_base64 ? `data:image/png;base64,${txData.qr_code_base64}` : undefined,
    expiresAt: input.expiresAt.toISOString(),
    simulated: false,
  };
}

/** O que o provedor simulado devolve num estorno. O começo diz que é de teste, como nos pagamentos simulados. */
export function simulatedRefundRef(): string {
  return `sim-estorno-${randomBytes(3).toString('hex')}`;
}

/** Encerra uma cobrança ainda não paga. Sem a confirmação do provedor, lança erro. Na simulação, a confirmação é imediata. */
export async function cancelCharge(providerRef: string, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (paymentsMode(env) === 'simulado') return;
  // Chamada real à API do Mercado Pago. NÃO TESTADA contra a API real: validar no sandbox antes de produção.
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(providerRef)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${env.MERCADO_PAGO_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'cancelled' }),
  });
  if (!res.ok) throw new Error(`Mercado Pago recusou o encerramento da cobrança (${res.status}).`);
  const { status } = (await res.json()) as { status?: string };
  if (status !== 'cancelled') throw new Error('O Mercado Pago não confirmou o encerramento da cobrança.');
}
