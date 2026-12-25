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

const ORIGEM: Record<string, string> = { cliente: 'Cliente', sistema: 'Sistema', pagamento: 'Pagamento' };

/** Telefone com DDD, guardado só com os números. */
export const telefone = (numeros: string): string => numeros.replace(/^(\d\d)(\d{4,5})(\d{4})$/, '($1) $2-$3');

/** Quem fez o registro, sem o código interno da conta do cliente. */
export const quemRegistrou = (ator: string): string => (ator.startsWith('cliente:') ? 'Cliente' : ORIGEM[ator] ?? ator);

/** Converte um texto de percentual (0 a 1) em número exibido de 0 a 100. */
export const pct = (fracao: number): string => `${Math.round(fracao * 100)}%`;
