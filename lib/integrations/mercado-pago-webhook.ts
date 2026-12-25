// Aviso do Mercado Pago: leitura do corpo, mapeamento de status e consulta do pagamento na API.
// Em modo Mercado Pago o corpo do aviso NÃO é confiável: o status e o valor vêm da consulta à API.
import type { PaymentEvent } from '@/lib/services/payments';

export const MP_PAYMENTS_URL = 'https://api.mercadopago.com/v1/payments';

export interface ParsedNotification {
  eventId: string;
  type: string;
  paymentId: string;
  /** Presente apenas em modo simulado (o corpo não é confiável em modo Mercado Pago). */
  bodyStatus?: string;
  bodyOrderId?: string;
  bodyAmount?: number;
  bodyRefundId?: string;
}

export type ParseResult = { ok: true; value: ParsedNotification } | { ok: false; error: string };

function asId(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/** Identificador da devolução mais recente do pagamento, a que completou o estorno. */
function ultimoEstorno(refunds: unknown): string | undefined {
  return Array.isArray(refunds) ? asId((refunds.at(-1) as { id?: unknown } | undefined)?.id) ?? undefined : undefined;
}

/** Lê o JSON do aviso. Exige id do evento e data.id do pagamento. */
export function parseNotification(rawBody: string): ParseResult {
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { ok: false, error: 'Corpo do aviso não é JSON válido.' };
  }
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo do aviso inválido.' };
  const b = body as Record<string, unknown>;
  const eventId = asId(b.id);
  const type = typeof b.type === 'string' ? b.type : typeof b.topic === 'string' ? b.topic : '';
  const data = (b.data ?? {}) as Record<string, unknown>;
  const paymentId = asId(data.id);
  if (!eventId) return { ok: false, error: 'Aviso sem identificador do evento.' };
  if (!paymentId) return { ok: false, error: 'Aviso sem identificador do pagamento.' };
  return {
    ok: true,
    value: {
      eventId,
      type,
      paymentId,
      bodyStatus: typeof data.status === 'string' ? data.status : undefined,
      bodyOrderId: typeof data.external_reference === 'string' ? data.external_reference : undefined,
      bodyAmount: typeof data.transaction_amount === 'number' ? data.transaction_amount : undefined,
      bodyRefundId: ultimoEstorno(data.refunds),
    },
  };
}

/** O que o aviso pede. null = andamento normal, sem mudança no pedido. */
export type AvisoDoPagamento = PaymentEvent['status'] | 'cancelado' | 'contestado' | 'desconhecido' | null;

export function mapMercadoPagoStatus(status: string | undefined): AvisoDoPagamento {
  switch (status) {
    case 'approved':
      return 'aprovado';
    case 'rejected':
      return 'recusado';
    case 'expired':
      return 'expirado';
    case 'refunded':
      return 'estornado';
    case 'cancelled':
      return 'cancelado';
    case 'charged_back':
      return 'contestado';
    case 'pending':
    case 'in_process':
    case 'authorized':
      return null;
    default:
      return 'desconhecido';
  }
}

/** Nome da situação para a gestão ler. Só passa código simples: o resto do aviso não vai para o registro. */
export function nomeDaSituacao(status: string | undefined): string {
  if (!status) return 'não informada';
  if (status === 'in_mediation') return 'em mediação';
  return /^[a-z_]{2,40}$/.test(status) ? status : 'não reconhecida';
}

export interface FetchedPayment {
  id: string;
  status: string;
  transactionAmountCents: number;
  currencyId: string;
  orderId?: string;
  /** Só em pagamento estornado. */
  refundId?: string;
}

/** Converte o valor decimal da API para centavos inteiros, só na borda. */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Consulta o pagamento na API do Mercado Pago. Falha de rede ou resposta não OK lança erro,
 * para o aviso ser reenviado pelo provedor.
 */
export async function fetchMercadoPagoPayment(
  paymentId: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FetchedPayment> {
  // Pendência de sandbox: confirmar campos (status, transaction_amount, currency_id, external_reference, refunds) com um pagamento de teste.
  const res = await fetchImpl(`${MP_PAYMENTS_URL}/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Consulta do pagamento recusada pelo Mercado Pago (${res.status}).`);
  const data = (await res.json()) as {
    id?: number | string;
    status?: string;
    transaction_amount?: number;
    currency_id?: string;
    external_reference?: string;
    refunds?: unknown;
  };
  if (String(data.id) !== paymentId) throw new Error('Pagamento consultado não confere com o aviso.');
  return {
    id: String(data.id),
    status: data.status ?? '',
    transactionAmountCents: toCents(Number(data.transaction_amount ?? 0)),
    currencyId: data.currency_id ?? '',
    orderId: data.external_reference,
    refundId: ultimoEstorno(data.refunds),
  };
}
