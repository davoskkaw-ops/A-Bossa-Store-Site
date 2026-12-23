// Preço e margem. Fórmula do guia (página 17): preço = custo / (1 - taxas - margem).
export interface PriceInput {
  costCents: number | undefined;
  feesPercent: number;
  marginPercent: number;
}

export type PriceSuggestion =
  | { status: 'ok'; priceCents: number }
  | { status: 'incompleto'; message: string }
  | { status: 'invalido'; message: string };

export function suggestPrice(input: PriceInput): PriceSuggestion {
  if (input.costCents === undefined || input.costCents === null) {
    return { status: 'incompleto', message: 'Falta o custo unitário. Preencha para sugerir o preço.' };
  }
  const denominator = 1 - (input.feesPercent + input.marginPercent) / 100;
  if (denominator <= 0) {
    return { status: 'invalido', message: 'Taxas somadas à margem chegam a 100% ou mais. Ajuste os percentuais.' };
  }
  return { status: 'ok', priceCents: Math.ceil(input.costCents / denominator) };
}

export interface ProfitInput {
  priceCents: number;
  costCents: number | undefined;
  feesPercent: number;
}

/** Lucro estimado. Sem custo, o resultado é null e a tela deve marcar como incompleto. */
export function estimatedProfitCents(input: ProfitInput): number | null {
  if (input.costCents === undefined || input.costCents === null) return null;
  const fees = Math.round((input.priceCents * input.feesPercent) / 100);
  return input.priceCents - input.costCents - fees;
}
