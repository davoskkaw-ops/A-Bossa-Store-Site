// Opções de compra de uma peça (cor, tamanho, volume) e visão pública do produto.
// Não inclui custo: esta forma é a que vai para o navegador.
import type { ArtKind, Department, OptionKey, Product } from '@/lib/data/types';
import { availableOf } from '@/lib/domain/stock';
import { categoryLabel, sortSizes } from './labels';

export interface VariantView {
  sku: string;
  color?: string;
  size?: string;
  volume?: string;
  available: number;
}

export interface ImageView {
  id: string;
  kind: 'frente' | 'corpo';
  alt: string;
  art: ArtKind;
  placeholder: boolean;
  color?: string;
  src?: string;
}

export interface ProductView {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  categoryLabel: string;
  department: Department;
  unisex: boolean;
  isNew: boolean;
  priceCents: number;
  description: string;
  details: string[];
  care: string;
  optionKeys: OptionKey[];
  fit?: string;
  images: ImageView[];
  variants: VariantView[];
}

export interface Selection {
  color?: string;
  size?: string;
  volume?: string;
}

export function toProductView(p: Product): ProductView {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    categoryLabel: categoryLabel(p.category),
    department: p.department,
    unisex: p.unisex,
    isNew: p.isNew,
    priceCents: p.priceCents,
    description: p.description,
    details: [...p.details],
    care: p.care,
    optionKeys: [...p.optionKeys],
    fit: p.fit,
    images: p.images.map((i) => ({
      id: i.id,
      kind: i.kind,
      alt: i.alt,
      art: i.art,
      placeholder: i.placeholder,
      color: i.color,
      src: i.src,
    })),
    variants: p.variants.map((v) => ({
      sku: v.sku,
      color: v.color,
      size: v.size,
      volume: v.volume,
      available: availableOf(v),
    })),
  };
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}

function defined(values: (string | undefined)[]): string[] {
  return values.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export function colorsOf(p: ProductView): string[] {
  return unique(defined(p.variants.map((v) => v.color)));
}

/** Tamanhos disponíveis na cor indicada (ou em todas as variantes quando não há cor). */
export function sizesOf(p: ProductView, color?: string): string[] {
  const scoped = p.variants.filter((v) => color === undefined || v.color === color);
  return sortSizes(unique(defined(scoped.map((v) => v.size))));
}

export function volumesOf(p: ProductView): string[] {
  return unique(defined(p.variants.map((v) => v.volume)));
}

export function findVariant(p: ProductView, sel: Selection): VariantView | undefined {
  return p.variants.find((v) => v.color === sel.color && v.size === sel.size && v.volume === sel.volume);
}

/** Primeira escolha que falta para formar uma variante. Tamanho nunca vem preenchido por padrão. */
export function missingChoice(p: ProductView, sel: Selection): 'cor' | 'tamanho' | 'volume' | null {
  if (colorsOf(p).length > 0 && !sel.color) return 'cor';
  if (sizesOf(p, sel.color).length > 0 && !sel.size) return 'tamanho';
  if (volumesOf(p).length > 0 && !sel.volume) return 'volume';
  return null;
}

/** Seleção inicial: apenas a cor (a primeira), para mostrar os tamanhos. Tamanho e volume ficam sem padrão. */
export function defaultSelection(p: ProductView): Selection {
  const colors = colorsOf(p);
  return colors.length > 0 ? { color: colors[0] } : {};
}

/**
 * Troca de cor. Se o tamanho escolhido não existir na nova cor, ele é desmarcado
 * e a mensagem explica o motivo (guia, página 10).
 */
export function selectionAfterColorChange(
  p: ProductView,
  sel: Selection,
  color: string,
): { selection: Selection; notice?: string } {
  const next: Selection = { ...sel, color };
  if (!sel.size || sizesOf(p, color).includes(sel.size)) return { selection: next };
  return {
    selection: { ...next, size: undefined },
    notice: `O tamanho ${sel.size} não existe na cor ${color}. Escolha outro tamanho.`,
  };
}
