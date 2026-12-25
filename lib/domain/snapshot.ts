// Recorte pequeno do catálogo levado ao navegador (sacola, busca rápida, checkout).
// O servidor sempre revalida preço e estoque na hora de fechar o pedido.
import type { ArtKind, Department, Product } from '@/lib/data/types';
import { availableOf } from './stock';
import { srcPrincipal } from './fotos';

export interface SnapshotVariant {
  sku: string;
  label: string;
  available: number;
  /** Cor da variação, para a busca achar a peça pela cor. */
  color?: string;
}

export interface SnapshotProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  tags: string[];
  priceCents: number;
  art: ArtKind;
  /** Foto principal da peça (caminho-base). Ausente = sem fotografia. */
  src?: string;
  /** Foto principal por cor, quando a peça tem foto própria de cada cor. */
  srcPorCor?: Record<string, string>;
  category: string;
  department: Department;
  unisex: boolean;
  /** Está em Novidades: a busca por "novidades" acha a peça. */
  isNew?: boolean;
  variants: SnapshotVariant[];
}

export function variantLabel(v: Pick<Product['variants'][number], 'color' | 'size' | 'volume'>): string {
  return [v.color, v.size, v.volume].filter(Boolean).join(' · ') || 'Único';
}

function fotosPorCor(p: Product): Record<string, string> | undefined {
  const cores = Array.from(new Set(p.variants.map((v) => v.color).filter((c): c is string => !!c)));
  const mapa: Record<string, string> = {};
  for (const cor of cores) {
    const src = srcPrincipal(p.images, cor);
    if (src) mapa[cor] = src;
  }
  return Object.keys(mapa).length > 0 ? mapa : undefined;
}

export function toSnapshot(p: Product): SnapshotProduct {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    tags: [...p.tags],
    priceCents: p.priceCents,
    art: p.images[0]?.art ?? 'acessorio',
    src: srcPrincipal(p.images),
    srcPorCor: fotosPorCor(p),
    category: p.category,
    department: p.department,
    unisex: p.unisex,
    isNew: p.isNew,
    variants: p.variants.map((v) => ({ sku: v.sku, label: variantLabel(v), available: availableOf(v), color: v.color })),
  };
}
