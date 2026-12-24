'use server';

// Server actions da compra: cotação da sacola (preço, estoque, frete e cupom) e criação do pedido.
// Nada disto confia no navegador: preço, frete, total e estoque são recalculados aqui.
import { revalidatePath } from 'next/cache';
import type { AccountState } from '@/app/actions/conta';
import { getSessionUser } from '@/lib/auth/session';
import { newId, read, write } from '@/lib/data/repository';
import type { Address } from '@/lib/data/types';
import type { CartLine } from '@/lib/domain/cart';
import { ENDERECO_DA_RETIRADA } from '@/lib/domain/retirada';
import { mesmoEndereco } from '@/lib/domain/tentativas';
import { cancelarPedidoComCobranca } from '@/lib/services/cancelamento';
import { createCheckout } from '@/lib/services/checkout';
import { formaRecusada } from '@/lib/services/textos';
import { cancelarPeloCliente, pedidoDoCliente, planejarCompraNovamente, type AvisoCompra } from '@/lib/services/atendimento';
import { buildCartQuote } from '@/components/store/cart-quote';
import {
  normalizeAddressInput,
  sanitizeLines,
  validateDados,
  validateEndereco,
  type AddressInput,
  type CartQuoteResult,
} from '@/components/store/checkout-rules';

const ADDRESS_LIMIT = 10;

export async function quoteCartAction(input: {
  lines: CartLine[];
  cep: string;
  couponCode?: string;
  method: 'pix' | 'cartao';
  /** Nova tentativa: a cotação é feita com os itens do pedido, e não com os da sacola. */
  pedidoId?: string;
  retirada?: boolean;
}): Promise<CartQuoteResult> {
  const lines = sanitizeLines(input?.lines);
  if (!lines) return { ok: false, error: 'Sua sacola precisa ser atualizada. Recarregue a página.' };
  const method = input.method === 'pix' ? 'pix' : 'cartao';
  const cep = typeof input.cep === 'string' ? input.cep.slice(0, 12) : '';
  const coupon = typeof input.couponCode === 'string' ? input.couponCode.trim().slice(0, 40) : '';
  const usuario = await getSessionUser();
  return read((state) => buildCartQuote(state, lines, cep, coupon, method, new Date(), usuario?.id ?? null, idDePedido(input.pedidoId), input.retirada === true));
}

function idDePedido(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor.length > 0 && valor.length <= 60 ? valor : undefined;
}

export interface CheckoutSubmitInput {
  lines: CartLine[];
  /** Nova tentativa de um pedido próprio: valem os itens dele. */
  pedidoId?: string;
  name: string;
  phone: string;
  addressId?: string;
  address?: AddressInput;
  saveAddress?: boolean;
  /** Retirada combinada: o endereço não é pedido nem guardado. O servidor confere se a loja oferece. */
  retirada?: boolean;
  method: 'pix' | 'cartao';
  /** Parcelas no cartão, conferidas de novo no servidor. */
  installments?: number;
  couponCode?: string;
  idempotencyKey: string;
  /** Total que o cliente viu na revisão. Se o servidor calcular outro, o pedido não é criado. */
  expectedTotalCents?: number;
  /** A pessoa já viu o aviso de que esta sacola foi paga há pouco e quer outro pedido igual. */
  confirmarRepetida?: boolean;
}

export type CheckoutSubmitResult =
  | { ok: true; orderId: string; orderNumber: number; jaAberto?: true }
  | {
      ok: false;
      errors: string[];
      fieldErrors?: Record<string, string>;
      shortages?: string[];
      totalChanged?: { totalCents: number };
      jaComprada?: { orderId: string; orderNumber: number };
      retryable?: boolean;
    };

const KEY_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

export async function createCheckoutAction(input: CheckoutSubmitInput): Promise<CheckoutSubmitResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, errors: ['Entre na sua conta para concluir o pedido.'] };

  const lines = sanitizeLines(input?.lines);
  if (!lines) return { ok: false, errors: ['Sua sacola precisa ser atualizada. Recarregue a página.'] };
  if (typeof input.idempotencyKey !== 'string' || !KEY_PATTERN.test(input.idempotencyKey)) {
    return { ok: false, errors: ['Tentativa inválida. Recarregue a página e tente de novo.'] };
  }
  if (input.method !== 'pix' && input.method !== 'cartao') {
    return { ok: false, errors: ['Escolha a forma de pagamento.'] };
  }
  const { method } = input;
  const recusa = await read((s) => formaRecusada(s, method));
  if (recusa) return { ok: false, errors: [recusa] };

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone : '';
  const dados = validateDados({ name, phone });
  if (Object.keys(dados).length > 0) {
    return { ok: false, errors: Object.values(dados), fieldErrors: dados };
  }

  const retirada = input.retirada === true;
  let address: Address;
  let saveForAccount = false;
  if (retirada) {
    address = ENDERECO_DA_RETIRADA;
  } else if (input.addressId) {
    const saved = await read((s) => s.users.find((u) => u.id === user.id)?.addresses.find((a) => a.id === input.addressId));
    if (!saved) {
      return { ok: false, errors: ['Escolha um endereço salvo válido.'], fieldErrors: { addressId: 'Endereço não encontrado.' } };
    }
    address = { ...saved };
  } else {
    const normalized = normalizeAddressInput(input.address);
    const errors = validateEndereco(normalized);
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors: Object.values(errors), fieldErrors: errors };
    }
    address = { id: newId('addr'), label: 'Entrega', ...normalized };
    saveForAccount = input.saveAddress === true;
  }

  const coupon = typeof input.couponCode === 'string' ? input.couponCode.trim().slice(0, 40) : '';
  const expectedTotalCents =
    typeof input.expectedTotalCents === 'number' && Number.isInteger(input.expectedTotalCents) ? input.expectedTotalCents : undefined;
  const result = await createCheckout({
    customer: { id: user.id, name, email: user.email, phone: phone.replace(/\D/g, '') },
    lines,
    pedidoId: idDePedido(input.pedidoId),
    address,
    retirada,
    method,
    installments: typeof input.installments === 'number' ? input.installments : undefined,
    couponCode: coupon || undefined,
    idempotencyKey: input.idempotencyKey,
    expectedTotalCents,
    confirmarRepetida: input.confirmarRepetida === true,
    now: new Date(),
  });

  if (!result.ok) {
    return {
      ok: false,
      errors: result.errors,
      shortages: result.shortages?.map((s) => `${s.name}: restam ${s.available} unidade(s).`),
      totalChanged: result.totalChanged,
      jaComprada: result.jaComprada,
      retryable: result.retryable,
    };
  }

  if (saveForAccount) {
    const copy = { ...address };
    await write((s) => {
      const u = s.users.find((x) => x.id === user.id);
      if (u && u.addresses.length < ADDRESS_LIMIT && !u.addresses.some((a) => mesmoEndereco(a, copy))) u.addresses.push(copy);
    });
  }

  revalidatePath('/conta');
  revalidatePath('/conta/pedidos');
  return { ok: true, orderId: result.orderId, orderNumber: result.orderNumber, jaAberto: result.jaAberto };
}

/** "Comprar novamente": devolve linhas para a sacola com estoque e preço atuais, e avisos do que mudou. */
export async function comprarNovamenteAction(
  orderId: string,
): Promise<{ ok: true; linhas: CartLine[]; avisos: AvisoCompra[] } | { ok: false; erro: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, erro: 'Entre na sua conta para comprar novamente.' };
  if (typeof orderId !== 'string' || orderId.length === 0 || orderId.length > 60) return { ok: false, erro: 'Pedido inválido.' };
  const plano = await read((s) => {
    const o = pedidoDoCliente(s, user.id, orderId);
    return o ? planejarCompraNovamente(s, o) : null;
  });
  if (!plano) return { ok: false, erro: 'Pedido não encontrado.' };
  return { ok: true, linhas: plano.linhas, avisos: plano.avisos };
}

/** Cancelamento pela própria pessoa: só o pedido dela, antes da separação e sem pagamento aprovado. */
export async function cancelarMeuPedidoAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para cancelar um pedido.' };
  const orderId = String(formData.get('orderId') ?? '').trim();
  const motivo = String(formData.get('motivo') ?? '');
  const agora = new Date();
  const r = await cancelarPedidoComCobranca(orderId, (s) => cancelarPeloCliente(s, user.id, orderId, motivo, agora), agora);
  if (!r.ok) return { ok: false, message: r.erro };
  revalidatePath(`/conta/pedidos/${orderId}`);
  revalidatePath('/conta/pedidos');
  return { ok: true, message: `Pedido cancelado. A reserva de estoque foi liberada.${r.cobrancaAberta ? ' Não pague a cobrança deste pedido.' : ''}` };
}
