import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { ProductCard } from '@/components/store/ProductCard';
import { loadFavoriteProducts } from '@/components/store/data';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Favoritos', robots: { index: false, follow: false } };

export default async function FavoritosPage() {
  const user = await requireUser('/conta/favoritos');
  const products = await loadFavoriteProducts(user.id);

  return (
    <div className={styles.stack}>
      <h1 className="h2">Favoritos</h1>
      {products.length === 0 ? (
        <div className="notice">
          <p>Nenhuma peça salva. Toque no coração na página de cada peça para guardar aqui.</p>
          <Link href="/feminino" className="btn btn--small">
            Ver o catálogo
          </Link>
        </div>
      ) : (
        <ul className="grid-products" role="list">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
