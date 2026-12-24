// Lançamentos financeiros do painel (P-49): custos fixos e variáveis, entradas, saídas e reservas.
// Função sobre StoreState. Quem chama confere o papel (app/actions/admin.ts) e faz a escrita dentro de write().
import { formatBRL, parseBRLToCents } from '@/lib/domain/money';
import type { FinanceEntry, StoreState } from '@/lib/data/types';
import { falha, ok, type Resultado } from './fulfillment';

export const TIPO_LANCAMENTO_LABEL: Record<FinanceEntry['kind'], string> = {
  custo_fixo: 'Custo fixo',
  custo_variavel: 'Custo variável',
  entrada: 'Entrada',
  saida: 'Saída',
  reserva: 'Reserva',
};

export interface LancamentoInput {
  kind: string;
  label: string;
  amountText: string;
  date: string;
}

/** Valida e grava um lançamento. Valor em reais (texto) vira centavos inteiros. */
export function registrarLancamento(state: StoreState, input: LancamentoInput, actor: string, now: Date): Resultado {
  if (!(input.kind in TIPO_LANCAMENTO_LABEL)) return falha('Escolha o tipo do lançamento.');
  const label = input.label.trim();
  if (label.length < 3 || label.length > 80) return falha('Descrição com 3 a 80 caracteres.');
  const valor = parseBRLToCents(input.amountText);
  if (valor === null || valor <= 0) return falha('Valor em reais, maior que zero, por exemplo 350,00.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(`${input.date}T00:00:00Z`))) {
    return falha('Data inválida.');
  }
  const at = now.toISOString();
  const kind = input.kind as FinanceEntry['kind'];
  state.financeEntries.push({
    id: `fin-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`,
    kind,
    label,
    amountCents: valor,
    date: input.date,
    actor,
    createdAt: at,
  });
  state.audit.push({
    at,
    actor,
    area: 'config',
    text: `Lançamento financeiro: ${TIPO_LANCAMENTO_LABEL[kind].toLowerCase()} ${label}, ${formatBRL(valor)} em ${input.date.split('-').reverse().join('/')}.`,
  });
  return ok('Lançamento registrado.');
}
