// Formatação para o painel. Datas sempre no fuso de Recife, para o time ver a mesma hora que a loja.
import { formatBRL } from '@/lib/domain/money';

export const reais = (cents: number): string => formatBRL(cents);

const fmtDataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Recife',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function dataHora(iso: string | undefined | null): string {
  if (!iso) return '—';
  const t = Date.parse(iso);
  return Number.isNaN(t) ? '—' : fmtDataHora.format(new Date(t));
}

/** Converte um texto de percentual (0 a 1) em número exibido de 0 a 100. */
export const pct = (fracao: number): string => `${Math.round(fracao * 100)}%`;
