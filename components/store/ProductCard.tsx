// Cartão de produto. Nome e preço sempre visíveis; no foco ou no cursor, revela a foto no corpo (quando houver).
import Link from 'next/link';
import { ProductArt } from '@/components/ui/ProductArt';
import type { Product } from '@/lib/data/types';
import { availableCount } from '@/lib/domain/catalog';
import { formatBRL } from '@/lib/domain/money';
import { categoryLabel } from './labels';

export function ProductCard({ product: p }: { product: Product }) {
  const front = p.images.find((i) => i.kind === 'frente') ?? p.images[0];
  const body = p.images.find((i) => i.kind === 'corpo');
  const soldOut = availableCount(p) === 0;

  return (
    <li>
      <Link href={`/produto/${p.slug}`} className="product-card">
        <div className={`product-card__media${body ? ' product-card__media--strip' : ''}`}>
          <ProductArt art={front?.art ?? 'acessorio'} src={front?.src} color={front?.color} alt={front?.alt} />
          {body ? <ProductArt art={body.art} src={body.src} className="product-card__alt" alt={body.alt} /> : null}
          {p.isNew ? <span className="badge badge--ok product-card__flag">Novidade</span> : null}
          {soldOut ? <span className="badge badge--erro product-card__out">Esgotado</span> : null}
        </div>
        <h3 className="product-card__name">{p.name}</h3>
        <p className="product-card__price price">{formatBRL(p.priceCents)}</p>
        <p className="product-card__cat muted">{categoryLabel(p.category)}</p>
      </Link>
    </li>
  );
}
