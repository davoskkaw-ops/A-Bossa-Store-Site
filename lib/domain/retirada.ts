// Retirada combinada: modalidade sem frete e sem endereço, que só existe quando a gestão liga e diz como funciona.
import type { Address, Order, SiteSettings } from '@/lib/data/types';
import type { ShippingQuote } from './shipping';

export const ROTULO_RETIRADA = 'Retirada combinada';
export const PRAZO_RETIRADA = 'Depois da aprovação do pagamento, o pedido mostra quando estiver disponível';
export const MAX_INSTRUCOES_RETIRADA = 400;

/** Pedido de retirada não guarda endereço de ninguém: os campos existem, vazios. */
export const ENDERECO_DA_RETIRADA: Address = { id: 'retirada', label: ROTULO_RETIRADA, cep: '', street: '', number: '', district: '', city: '', uf: '' };

/** Texto a mostrar na compra, ou null quando a loja não oferece retirada. Ligada sem texto não vale. */
export function instrucoesDeRetirada(settings: Pick<SiteSettings, 'pickup'>): string | null {
  return (settings.pickup?.enabled && settings.pickup.instructions.trim()) || null;
}

export function cotarRetirada(settings: Pick<SiteSettings, 'pickup'>): ShippingQuote {
  if (!instrucoesDeRetirada(settings)) {
    return { status: 'indisponivel', message: 'A retirada não está disponível agora. Escolha a entrega no endereço para continuar.' };
  }
  return {
    status: 'ok',
    id: 'retirada',
    label: ROTULO_RETIRADA,
    priceCents: 0,
    days: PRAZO_RETIRADA,
  };
}

/** A peça já não está com a loja. Na retirada, "disponível" ainda é estoque da loja; só sai quando a pessoa recebe. */
export function pecaSaiu(o: Pick<Order, 'fulfillment' | 'pickup'>): boolean {
  return o.fulfillment === 'entregue' || (o.fulfillment === 'enviado' && !o.pickup);
}
