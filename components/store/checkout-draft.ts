// Rascunho de CEP e cupom entre a sacola e o checkout (somente na sessão do navegador).
// Não guarda nome, telefone, endereço completo nem qualquer dado de pagamento.
const KEY = 'bossa.checkout.v1';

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

export function clearCheckoutDraft(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* nada a limpar */
  }
}
