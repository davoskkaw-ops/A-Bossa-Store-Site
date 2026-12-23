// Dinheiro sempre em centavos inteiros. Conversões só na borda da apresentação.

const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(cents: number): string {
  return formatter.format(cents / 100);
}

/** Converte "189,00" ou "189.00" ou "189" em centavos. Retorna null quando inválido. */
export function parseBRLToCents(input: string): number | null {
  const cleaned = input.trim().replace(/[R$\s]/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(value) ? value : null;
}

/** Aplica percentual inteiro sobre centavos, arredondando para baixo. */
export function percentOf(cents: number, percent: number): number {
  return Math.floor((cents * percent) / 100);
}

export function sumCents(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}
