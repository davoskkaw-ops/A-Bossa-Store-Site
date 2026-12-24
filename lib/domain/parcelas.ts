// Parcelas no cartão: só as que a loja configurou, sempre sobre o mesmo total. Nenhum juro é calculado aqui.
import type { SiteSettings } from '@/lib/data/types';
import { formatBRL } from './money';

export const MAX_PARCELAS = 12;

export interface Parcela {
  n: number;
  /** A primeira parcela leva os centavos que não dividem por igual. */
  primeiraCents: number;
  demaisCents: number;
}

export function dividirEmParcelas(totalCents: number, n: number): Parcela {
  const demaisCents = Math.floor(totalCents / n);
  return { n, primeiraCents: totalCents - demaisCents * (n - 1), demaisCents };
}

/** Opções vigentes para o total: à vista e, se a loja permite, de 2 parcelas até o máximo, respeitando a mínima. */
export function opcoesDeParcelas(totalCents: number, regra: SiteSettings['installments']): Parcela[] {
  const max = Math.min(MAX_PARCELAS, Math.max(1, regra?.max ?? 1));
  const minima = Math.max(1, regra?.minCents ?? 0);
  return Array.from({ length: max }, (_, i) => dividirEmParcelas(totalCents, i + 1)).filter((p) => p.n === 1 || p.demaisCents >= minima);
}

export function textoDaParcela(p: Parcela): string {
  if (p.n === 1) return `À vista, ${formatBRL(p.primeiraCents)}`;
  if (p.primeiraCents === p.demaisCents) return `${p.n}x de ${formatBRL(p.demaisCents)}`;
  return `${p.n}x: a primeira de ${formatBRL(p.primeiraCents)} e as outras de ${formatBRL(p.demaisCents)}`;
}

/** Para a lista de escolha, que no celular não cabe a frase inteira. A diferença da primeira parcela fica na dica do campo. */
export function textoCurtoDaParcela(p: Parcela): string {
  return p.n === 1 ? textoDaParcela(p) : `${p.n}x de ${formatBRL(p.demaisCents)}`;
}
