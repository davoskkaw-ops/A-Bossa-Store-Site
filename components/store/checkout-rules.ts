// Regras de formulário e tipos da compra. Usadas no navegador (feedback imediato) e no servidor
// (validação final nas server actions). Funções puras.
import type { CartLine } from '@/lib/domain/cart';
import type { Parcela } from '@/lib/domain/parcelas';
import type { DiscountSource } from '@/lib/domain/pricing';
import { checkPasswordPolicy, isValidCep, isValidEmail, normalizeCep, requireText } from '@/lib/domain/validation';

export const UF_LIST = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
  'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export type FieldErrors = Record<string, string>;

export interface AddressInput {
  cep: string;
  street: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  uf: string;
}

export function isValidPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return /^\d{10,11}$/.test(digits) && !/^(\d)\1+$/.test(digits);
}

/** Nome completo: obrigatório, até 120 caracteres, com nome e sobrenome. */
export function validateNomeCompleto(raw: string): string | undefined {
  const requiredError = requireText(raw, 'Nome completo', 120);
  if (requiredError) return requiredError;
  if (raw.trim().split(/\s+/).length < 2) return 'Informe nome e sobrenome.';
  return undefined;
}

export function validateDados(input: { name: string; phone: string }): FieldErrors {
  const errors: FieldErrors = {};
  const nameError = validateNomeCompleto(input.name);
  if (nameError) errors.name = nameError;
  if (!isValidPhone(input.phone)) errors.phone = 'Informe um telefone com DDD, com 10 ou 11 números.';
  return errors;
}

export function normalizeAddressInput(
  input: Partial<Record<keyof AddressInput, string | undefined>> | undefined,
): AddressInput {
  const complement = (input?.complement ?? '').trim();
  return {
    cep: normalizeCep(input?.cep ?? ''),
    street: (input?.street ?? '').trim(),
    number: (input?.number ?? '').trim(),
    complement: complement || undefined,
    district: (input?.district ?? '').trim(),
    city: (input?.city ?? '').trim(),
    uf: (input?.uf ?? '').trim().toUpperCase(),
  };
}

export function validateEndereco(input: AddressInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!isValidCep(input.cep)) errors.cep = 'Informe um CEP com 8 números.';
  const street = requireText(input.street, 'Logradouro', 160, 'Informe a rua, avenida ou logradouro.');
  if (street) errors.street = street;
  const number = requireText(input.number, 'Número', 20, 'Informe o número ou s/n.');
  if (number) errors.number = number;
  if (input.complement && input.complement.length > 60) errors.complement = 'Complemento tem no máximo 60 caracteres.';
  const district = requireText(input.district, 'Bairro', 80, 'Informe o bairro.');
  if (district) errors.district = district;
  const city = requireText(input.city, 'Cidade', 80, 'Informe a cidade.');
  if (city) errors.city = city;
  if (!(UF_LIST as readonly string[]).includes(input.uf)) errors.uf = 'Escolha a UF.';
  return errors;
}

export function validateCadastro(input: { name: string; email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  const nameError = validateNomeCompleto(input.name);
  if (nameError) errors.name = nameError;
  if (!isValidEmail(input.email)) errors.email = 'Informe um e-mail válido.';
  const policy = checkPasswordPolicy(input.password);
  if (!policy.ok) errors.password = policy.message ?? 'Senha inválida.';
  return errors;
}

export function validateLogin(input: { email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!isValidEmail(input.email)) errors.email = 'Informe um e-mail válido.';
  if (!input.password) errors.password = 'Informe sua senha.';
  return errors;
}

/** Aceita só o formato da sacola (variante e quantidade). Retorna null quando inválido. */
export function sanitizeLines(raw: unknown): CartLine[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 50) return null;
  const out: CartLine[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const { productId, variantId, qty } = item as Record<string, unknown>;
    if (typeof productId !== 'string' || typeof variantId !== 'string') return null;
    if (productId.length > 60 || variantId.length > 60) return null;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > 10) return null;
    out.push({ productId, variantId, qty });
  }
  return out;
}

export interface CartQuoteItem {
  productId: string;
  variantId: string;
  name: string;
  optionsLabel: string;
  unitPriceCents: number;
  qty: number;
  lineTotalCents: number;
  available: number;
  status: 'ok' | 'indisponivel' | 'estoque_insuficiente';
}

export type ShippingView =
  | { status: 'ok'; label: string; priceCents: number; days: string }
  | { status: 'indisponivel' | 'cep_invalido' | 'sem_cep'; message: string };

export interface CartTotalsView {
  discountCents: number;
  pixDiscountCents: number;
  couponDiscountCents: number;
  discountSource: DiscountSource;
  totalCents: number;
}

/** Pagamento sem resposta: Pix no prazo, cartão em processamento ou valor recebido em conferência. */
export interface PixAbertoView {
  id: string;
  number: number;
  totalCents: number;
  situacao: 'pix' | 'cartao' | 'conferencia';
  /** Validade do Pix. */
  expiresAt?: string;
  /** true quando o pedido tem exatamente os itens da sacola: confirmar de novo leva a ele. */
  mesmaSacola: boolean;
}

export interface CartQuote {
  ok: true;
  items: CartQuoteItem[];
  subtotalCents: number;
  shipping: ShippingView;
  /** Só existe quando há frete cotado. Cotação indisponível nunca vira total com frete zero. */
  totals: CartTotalsView | null;
  couponError?: string;
  /** Parcelas vigentes para o total, só quando a cotação é para cartão. */
  parcelas?: Parcela[];
  canCheckout: boolean;
  /** Pagamento sem resposta de um pedido desta pessoa. A sacola e o checkout avisam antes de outra confirmação. */
  pixAberto?: PixAbertoView;
}

export type CartQuoteResult = CartQuote | { ok: false; error: string };
