// Recorte pequeno do catálogo levado ao navegador (sacola, busca rápida, checkout).
// O servidor sempre revalida preço e estoque na hora de fechar o pedido.
import type { ArtKind, Department, Product } from '@/lib/data/types';
import { availableOf } from './stock';

export interface SnapshotVariant {
  sku: string;
  label: string;
  available: number;
}

export interface SnapshotProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  tags: string[];
  priceCents: number;
  art: ArtKind;
  category: string;
  department: Department;
  unisex: boolean;
  variants: SnapshotVariant[];
}

export function variantLabel(v: Pick<Product['variants'][number], 'color' | 'size' | 'volume'>): string {
  return [v.color, v.size, v.volume].filter(Boolean).join(' · ') || 'Único';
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
    category: p.category,
    department: p.department,
    unisex: p.unisex,
    variants: p.variants.map((v) => ({ sku: v.sku, label: variantLabel(v), available: availableOf(v) })),
  };
}
