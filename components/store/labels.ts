// Rótulos, faixas de preço e ordem de tamanhos da vitrine. Funções puras (servidor e navegador).
import type { Department } from '@/lib/data/types';
import type { SortKey } from '@/lib/domain/catalog';

export const CATEGORY_LABEL: Record<string, string> = {
  camisa: 'Camisas',
  camiseta: 'Camisetas',
  blazer: 'Blazers',
  calca: 'Calças',
  vestido: 'Vestidos',
  blusa: 'Blusas',
  malha: 'Malhas',
  jaqueta: 'Jaquetas',
  relogio: 'Relógios',
  perfume: 'Perfumes',
  bolsa: 'Bolsas',
  cinto: 'Cintos',
  acessorio: 'Acessórios',
};

export function categoryLabel(slug: string): string {
  return CATEGORY_LABEL[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}

export const DEPARTMENT_LABEL: Record<Department | 'novidades', string> = {
  feminino: 'Feminino',
  masculino: 'Masculino',
  complementos: 'Complementos',
  novidades: 'Novidades',
};

export const PRICE_BANDS = [
  { id: 'ate-200', label: 'Até R$ 200', minCents: undefined, maxCents: 20000 },
  { id: '200-400', label: 'De R$ 200,01 a R$ 400', minCents: 20001, maxCents: 40000 },
  { id: 'acima-400', label: 'Acima de R$ 400', minCents: 40001, maxCents: undefined },
] as const;

export type PriceBandId = (typeof PRICE_BANDS)[number]['id'];

export const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: 'relevancia', label: 'Relevância' },
  { id: 'novidades', label: 'Novidades' },
  { id: 'preco-asc', label: 'Menor preço' },
  { id: 'preco-desc', label: 'Maior preço' },
];

const SIZE_RANK = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG', 'XGG'];

function sizeKey(size: string): [number, number, string] {
  const upper = size.trim().toUpperCase();
  const idx = SIZE_RANK.indexOf(upper);
  if (idx >= 0) return [0, idx, upper];
  const num = Number(size.replace(',', '.'));
  if (size.trim() !== '' && Number.isFinite(num)) return [1, num, size];
  return [2, 0, size];
}

/** Ordena tamanhos: letras (PP a GG), depois números em ordem crescente, depois o restante. */
export function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) => {
    const ka = sizeKey(a);
    const kb = sizeKey(b);
    return ka[0] - kb[0] || ka[1] - kb[1] || ka[2].localeCompare(kb[2], 'pt-BR');
  });
}

/** Amostras de cor (apenas apresentação). Cores fora da lista usam um tom neutro. */
const SWATCH: Record<string, string> = {
  Marfim: '#F8F4EB',
  Linho: '#E4D8C6',
  Areia: '#D8C6A6',
  Café: '#39271F',
  Cacau: '#564036',
  Caramelo: '#A8693A',
  Prata: '#C9CACD',
  Ouro: '#C8A45C',
};

export function swatchFor(color: string): string {
  return SWATCH[color] ?? '#D8CCBA';
}
