// Frete. Sem integração ativa, apenas a entrega local (Recife) tem valor. Fora dela a cotação
// fica indisponível: uma cotação indisponível nunca vira frete zero.
import { isValidCep, normalizeCep } from './validation';
import type { FulfillmentStatus, Order, SiteSettings } from '@/lib/data/types';

export type ShippingQuote =
  | { status: 'ok'; id: string; label: string; priceCents: number; days: string }
  | { status: 'indisponivel'; message: string }
  | { status: 'cep_invalido'; message: string };

/** Só a transportadora posta a caixa e devolve um código. Na entrega da própria loja e na retirada não há o que registrar. */
export function exigeRastreio(o: Pick<Order, 'pickup' | 'carrier'>): boolean {
  return !!o.carrier && !o.pickup;
}

/** A loja saiu com o pedido, e não há código para acompanhar. Vale para o pedido e para o que o cliente vê dele. */
export function saiuParaEntrega(o: { fulfillment: FulfillmentStatus; trackingCode?: string; retirada?: string }): boolean {
  return o.fulfillment === 'enviado' && !o.trackingCode && !o.retirada;
}

export function isInLocalArea(cep: string, settings: Pick<SiteSettings, 'localDeliveryCep'>): boolean {
  const digits = normalizeCep(cep);
  if (!isValidCep(digits)) return false;
  const { from, to } = settings.localDeliveryCep;
  return digits >= from && digits <= to;
}

export function quoteShipping(
  cep: string,
  subtotalCents: number,
  settings: Pick<SiteSettings, 'localDeliveryCep' | 'localDeliveryCents' | 'freeShippingFromCents'>,
): ShippingQuote {
  if (!isValidCep(cep)) return { status: 'cep_invalido', message: 'Informe um CEP com 8 números.' };
  if (!isInLocalArea(cep, settings)) {
    return {
      status: 'indisponivel',
      message: 'Cotação de frete indisponível para este CEP no momento. Tente novamente mais tarde ou fale com a equipe.',
    };
  }
  const free = settings.freeShippingFromCents !== null && subtotalCents >= settings.freeShippingFromCents;
  return {
    status: 'ok',
    id: `local-${normalizeCep(cep)}`,
    label: 'Entrega local no Recife',
    priceCents: free ? 0 : settings.localDeliveryCents,
    days: 'Prazo confirmado após a aprovação do pagamento',
  };
}
