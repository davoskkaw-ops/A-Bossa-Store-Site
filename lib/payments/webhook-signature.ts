// Assinatura dos avisos de pagamento. Formato do cabeçalho: "sha256=<hex>" sobre o corpo bruto.
// PENDÊNCIA: confirmar o formato exato do cabeçalho do Mercado Pago na documentação antes de produção.
import { createHmac, timingSafeEqual } from 'node:crypto';

export function signBody(rawBody: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

export function verifyWebhookSignature(rawBody: string, header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const expected = Buffer.from(signBody(rawBody, secret));
  const given = Buffer.from(header.trim());
  return expected.length === given.length && timingSafeEqual(expected, given);
}
