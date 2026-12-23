// Frete. Sem integração ativa, apenas a entrega local (Recife) tem valor. Fora dela a cotação
// fica indisponível: uma cotação indisponível nunca vira frete zero.
import { isValidCep, normalizeCep } from './validation';
import type { SiteSettings } from '@/lib/data/types';

export type ShippingQuote =
  | { status: 'ok'; id: string; label: string; priceCents: number; days: string }
  | { status: 'indisponivel'; message: string }
  | { status: 'cep_invalido'; message: string };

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
