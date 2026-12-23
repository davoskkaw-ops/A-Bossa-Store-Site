'use server';

// Server actions da compra: cotação da sacola (preço, estoque, frete e cupom) e criação do pedido.
// Nada disto confia no navegador: preço, frete, total e estoque são recalculados aqui.
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { getSessionUser } from '@/lib/auth/session';
import { isValidEmail } from '@/lib/domain/validation';
import { newId, read, write } from '@/lib/data/repository';
import type { Address } from '@/lib/data/types';
import type { CartLine } from '@/lib/domain/cart';
import { createCheckout } from '@/lib/services/checkout';
import { pedidoDoCliente, planejarCompraNovamente, type AvisoCompra } from '@/lib/services/atendimento';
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
}): Promise<CartQuoteResult> {
  const lines = sanitizeLines(input?.lines);
  if (!lines) return { ok: false, error: 'Sua sacola precisa ser atualizada. Recarregue a página.' };
  const method = input.method === 'pix' ? 'pix' : 'cartao';
  const cep = typeof input.cep === 'string' ? input.cep.slice(0, 12) : '';
  const coupon = typeof input.couponCode === 'string' ? input.couponCode.trim().slice(0, 40) : '';
  const usuario = await getSessionUser();
  return read((state) => buildCartQuote(state, lines, cep, coupon, method, new Date(), usuario?.id ?? null));
}

export interface CheckoutSubmitInput {
  lines: CartLine[];
  name: string;
  phone: string;
  email?: string;
  addressId?: string;
  address?: AddressInput;
  saveAddress?: boolean;
  method: 'pix' | 'cartao';
  couponCode?: string;
  idempotencyKey: string;
  /** Total que o cliente viu na revisão. Se o servidor calcular outro, o pedido não é criado. */
  expectedTotalCents?: number;
}

export type CheckoutSubmitResult =
  | { ok: true; orderId: string; orderNumber: number }
  | {
      ok: false;
      errors: string[];
      fieldErrors?: Record<string, string>;
      shortages?: string[];
      totalChanged?: { totalCents: number };
      retryable?: boolean;
    };

const KEY_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

export async function createCheckoutAction(input: CheckoutSubmitInput): Promise<CheckoutSubmitResult> {
  const user = await getSessionUser();
  const jar = await cookies();

  const lines = sanitizeLines(input?.lines);
  if (!lines) return { ok: false, errors: ['Sua sacola precisa ser atualizada. Recarregue a página.'] };
  if (typeof input.idempotencyKey !== 'string' || !KEY_PATTERN.test(input.idempotencyKey)) {
    return { ok: false, errors: ['Tentativa inválida. Recarregue a página e tente de novo.'] };
  }
  if (input.method !== 'pix' && input.method !== 'cartao') {
    return { ok: false, errors: ['Escolha a forma de pagamento.'] };
  }

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone : '';
  const email = user?.email ?? (typeof input.email === 'string' ? input.email.trim().toLowerCase() : '');
  const dados = validateDados({ name, phone });
  if (!user && !isValidEmail(email)) dados.email = 'Informe um e-mail válido para acompanhar o pedido.';
  if (Object.keys(dados).length > 0) {
    return { ok: false, errors: Object.values(dados), fieldErrors: dados };
  }

  let guestId = jar.get('bossa_guest_id')?.value;
  let guestToken = jar.get('bossa_guest_token')?.value;
  if (!user) {
    if (!guestId) guestId = newId('guest');
    if (!guestToken) guestToken = newId('gt');
    jar.set('bossa_guest_id', guestId, { httpOnly: true, sameSite: 'lax', path: '/' });
    jar.set('bossa_guest_token', guestToken, { httpOnly: true, sameSite: 'lax', path: '/' });
  }

  const customerId = user?.id ?? guestId!;

  let address: Address;
  let saveForAccount = false;
  if (input.addressId && user) {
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
    saveForAccount = !!user && input.saveAddress === true;
  }

  const coupon = typeof input.couponCode === 'string' ? input.couponCode.trim().slice(0, 40) : '';
  const expectedTotalCents =
    typeof input.expectedTotalCents === 'number' && Number.isInteger(input.expectedTotalCents) ? input.expectedTotalCents : undefined;
  const result = await createCheckout({
    customer: { id: customerId, name, email, phone: phone.replace(/\D/g, ''), guestToken: user ? undefined : guestToken },
    lines,
    address,
    method: input.method,
    couponCode: coupon || undefined,
    idempotencyKey: input.idempotencyKey,
    expectedTotalCents,
    now: new Date(),
  });

  if (!result.ok) {
    return {
      ok: false,
      errors: result.errors,
      shortages: result.shortages?.map((s) => `${s.name}: restam ${s.available} unidade(s).`),
      totalChanged: result.totalChanged,
      retryable: result.retryable,
    };
  }

  if (saveForAccount && user) {
    const copy = { ...address };
    await write((s) => {
      const u = s.users.find((x) => x.id === user.id);
      if (u && u.addresses.length < ADDRESS_LIMIT) u.addresses.push(copy);
    });
  }

  revalidatePath('/conta');
  revalidatePath('/conta/pedidos');
  return { ok: true, orderId: result.orderId, orderNumber: result.orderNumber };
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

