// Rascunhos do checkout, só na sessão desta aba do navegador. Nenhum dado de pagamento é guardado: de pagamento,
// ficam apenas a escolha entre Pix e cartão e o número de parcelas.
import type { Address } from '@/lib/data/types';
import { normalizeAddressInput, validateDados, validateEndereco } from './checkout-rules';

/** CEP e cupom, partilhados entre a sacola e o checkout. */
const KEY = 'bossa.checkout.v1';
/** O que já foi preenchido no checkout. A nova tentativa de um pedido usa a própria chave, com o id dele. */
const KEY_DADOS = 'bossa.checkout.dados.v1';

export interface CheckoutDraft {
  cep: string;
  cupom: string;
}

const EMPTY: CheckoutDraft = { cep: '', cupom: '' };

export function loadCheckoutDraft(): CheckoutDraft {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const data = JSON.parse(raw) as Partial<CheckoutDraft>;
    return {
      cep: typeof data.cep === 'string' ? data.cep.slice(0, 9) : '',
      cupom: typeof data.cupom === 'string' ? data.cupom.slice(0, 40) : '',
    };
  } catch {
    return EMPTY;
  }
}

export function saveCheckoutDraft(draft: CheckoutDraft): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ cep: draft.cep.slice(0, 9), cupom: draft.cupom.slice(0, 40) }));
  } catch {
    /* armazenamento bloqueado: o rascunho fica só na tela */
  }
}

export interface NovoEndereco {
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
}

export const ENDERECO_VAZIO: NovoEndereco = { cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '' };

export interface DadosDraft {
  step: 1 | 2 | 3;
  name: string;
  phone: string;
  /** Id do endereço salvo escolhido, ou "novo". */
  choice: string;
  novo: NovoEndereco;
  saveNew: boolean;
  /** Retirada combinada no lugar da entrega: dispensa o endereço. */
  retirada: boolean;
  method: 'pix' | 'cartao';
  parcelas: number;
  /** Cupom da nova tentativa. Na compra comum ele fica no rascunho partilhado com a sacola. */
  cupom?: string;
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Lê o rascunho guardado e devolve só o que ainda vale. O de outra conta é ignorado, um endereço salvo que não existe
 * mais vira endereço novo, a retirada só volta se a loja ainda a oferece, e a etapa nunca passa da primeira que ainda tem algo a preencher.
 */
export function lerDadosDraft(raw: string | null, dono: string, addresses: readonly Pick<Address, 'id'>[], podeRetirar: boolean): DadosDraft | null {
  if (!raw) return null;
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || d.dono !== dono) return null;
  const n = (d.novo && typeof d.novo === 'object' ? d.novo : {}) as Record<string, unknown>;
  const novo: NovoEndereco = {
    cep: texto(n.cep, 9),
    street: texto(n.street, 160),
    number: texto(n.number, 20),
    complement: texto(n.complement, 60),
    district: texto(n.district, 80),
    city: texto(n.city, 80),
    uf: texto(n.uf, 2),
  };
  const name = texto(d.name, 120);
  const phone = texto(d.phone, 20);
  const choice = addresses.some((a) => a.id === d.choice) ? (d.choice as string) : 'novo';
  const dadosOk = Object.keys(validateDados({ name: name.trim(), phone })).length === 0;
  const retirada = podeRetirar && d.retirada === true;
  const enderecoOk = retirada || choice !== 'novo' || Object.keys(validateEndereco(normalizeAddressInput(novo))).length === 0;
  const limite = !dadosOk ? 1 : !enderecoOk ? 2 : 3;
  const pedida = d.step === 3 ? 3 : d.step === 2 ? 2 : 1;
  return {
    step: Math.min(pedida, limite) as DadosDraft['step'],
    name,
    phone,
    choice,
    novo,
    saveNew: d.saveNew === true,
    retirada,
    method: d.method === 'cartao' ? 'cartao' : 'pix',
    parcelas: typeof d.parcelas === 'number' && Number.isInteger(d.parcelas) ? d.parcelas : 1,
    cupom: typeof d.cupom === 'string' ? d.cupom.slice(0, 40) : undefined,
  };
}

/** CEP trocado na sacola depois do rascunho: vale o novo, e a rua do CEP antigo sai para não ir errada na entrega. */
export function comCepDaSacola(
  d: DadosDraft,
  cepDaSacola: string,
  addresses: readonly Pick<Address, 'id' | 'cep'>[],
): DadosDraft {
  const cep = cepDaSacola.replace(/\D/g, '');
  const atual = d.choice === 'novo' ? d.novo.cep : addresses.find((a) => a.id === d.choice)?.cep ?? '';
  if (cep.length !== 8 || cep === atual.replace(/\D/g, '')) return d;
  const salvo = addresses.find((a) => a.cep === cep);
  if (salvo) return { ...d, choice: salvo.id };
  return {
    ...d,
    step: d.retirada ? d.step : (Math.min(d.step, 2) as DadosDraft['step']),
    choice: 'novo',
    novo: { ...ENDERECO_VAZIO, cep: `${cep.slice(0, 5)}-${cep.slice(5)}` },
  };
}

const chaveDosDados = (pedidoId?: string) => (pedidoId ? `${KEY_DADOS}.${pedidoId}` : KEY_DADOS);

export function loadDadosDraft(
  dono: string,
  addresses: readonly Pick<Address, 'id'>[],
  podeRetirar: boolean,
  pedidoId?: string,
): DadosDraft | null {
  try {
    return lerDadosDraft(window.sessionStorage.getItem(chaveDosDados(pedidoId)), dono, addresses, podeRetirar);
  } catch {
    return null;
  }
}

export function saveDadosDraft(dono: string, draft: DadosDraft, pedidoId?: string): void {
  try {
    window.sessionStorage.setItem(chaveDosDados(pedidoId), JSON.stringify({ ...draft, dono }));
  } catch {
    /* armazenamento bloqueado: o rascunho fica só na tela */
  }
}

export function clearDadosDraft(pedidoId?: string): void {
  try {
    window.sessionStorage.removeItem(chaveDosDados(pedidoId));
  } catch {
    /* nada a limpar */
  }
}

export function clearCheckoutDraft(): void {
  clearDadosDraft();
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* nada a limpar */
  }
}
