import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { GradeDePecas } from '@/components/store/GradeDePecas';
import { ProductCard } from '@/components/store/ProductCard';
import { loadFavoriteProducts } from '@/components/store/data';
import styles from '@/components/store/conta.module.css';

export const metadata: Metadata = { title: 'Favoritos', robots: { index: false, follow: false } };

export default async function FavoritosPage() {
  const user = await requireUser('/conta/favoritos');
  const products = await loadFavoriteProducts(user.id);

  return (
    <>
      <h1 className={`h1 ${styles.titulo}`}>Favoritos</h1>
      {products.length === 0 ? (
        <div className={styles.vazio}>
          <p>Nenhuma peça salva. Toque no coração na página de uma peça para guardar aqui.</p>
          <Link href="/novidades" className="btn btn--primary">
            Ver novidades
          </Link>
        </div>
      ) : (
        <GradeDePecas rotulo="Peças favoritas">
          {products.map((p, i) => (
            <ProductCard key={p.id} product={p} nivel={2} prioridade={i < 4} />
          ))}
        </GradeDePecas>
      )}
    </>
  );
}
