import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { BRAND } from '@/lib/config/brand';
import { categoryLabel, DEPARTMENT_LABEL } from '@/components/store/labels';
import { ProductCard } from '@/components/store/ProductCard';
import { ProductGallery } from '@/components/store/ProductGallery';
import { ProductBuy } from '@/components/store/ProductBuy';
import { toProductView } from '@/components/store/product-options';
import {
  loadFavoriteIds,
  loadPublishedProductBySlug,
  loadPublishedProducts,
  loadStoreSettings,
} from '@/components/store/data';
import styles from '@/components/store/store.module.css';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadPublishedProductBySlug(slug);
  if (!product) return { title: 'Peça não encontrada', robots: { index: false } };
  const description = product.description.slice(0, 160);
  return {
    title: product.name,
    description,
    alternates: { canonical: `/produto/${product.slug}` },
    openGraph: { title: `${product.name} · Bossa`, description, type: 'website' },
  };
}

export default async function ProdutoPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = await loadPublishedProductBySlug(slug);
  if (!product) notFound();

  const [user, settings, all] = await Promise.all([getSessionUser(), loadStoreSettings(), loadPublishedProducts()]);
  const favoriteIds = user ? await loadFavoriteIds(user.id) : [];
  const view = toProductView(product);

  const sameCategory = all.filter((p) => p.id !== product.id && p.category === product.category);
  const sameDepartment = all.filter(
    (p) => p.id !== product.id && p.category !== product.category && p.department === product.department,
  );
  const related = [...sameCategory, ...sameDepartment].slice(0, 4);

  const inStock = view.variants.some((v) => v.available > 0);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    brand: { '@type': 'Brand', name: product.brand },
    category: categoryLabel(product.category),
    offers: {
      '@type': 'Offer',
      url: `${BRAND.siteUrl}/produto/${product.slug}`,
      priceCurrency: BRAND.currency,
      price: (product.priceCents / 100).toFixed(2),
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
  // Escapa "<" para que nenhum texto da peça feche a tag do script.
  const jsonLdText = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText }} />

      <div className="container section">
        <nav aria-label="Caminho" className={styles.crumbsNav}>
          <ol className={styles.crumbs}>
            <li>
              <Link href="/">Início</Link>
            </li>
            <li>
              <Link href={`/${product.department}`}>{DEPARTMENT_LABEL[product.department]}</Link>
            </li>
            <li aria-current="page">{product.name}</li>
          </ol>
        </nav>

        <div className={styles.pdp}>
          <ProductGallery name={product.name} images={view.images} />
          <ProductBuy
            product={view}
            threshold={settings.lowStockThreshold}
            isLoggedIn={!!user}
            favorited={favoriteIds.includes(product.id)}
          />
        </div>

        <section className={styles.details} aria-labelledby="detalhes-peca">
          <h2 id="detalhes-peca" className="h2">
            Detalhes da peça
          </h2>
          <div className={styles.detailsGrid}>
            <div>
              <h3 className="h3">Descrição</h3>
              <p>{product.description}</p>
            </div>
            <div>
              <h3 className="h3">Composição e detalhes</h3>
              <ul className={styles.plainList}>
                {product.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="h3">Cuidados</h3>
              <p>{product.care}</p>
            </div>
          </div>
          <p className="hint">
            Caimento e medidas: informação ainda não cadastrada para esta peça (pendência).
          </p>
        </section>

        {related.length > 0 ? (
          <section className={styles.related} aria-labelledby="pecas-semelhantes">
            <h2 id="pecas-semelhantes" className="h3">
              Peças semelhantes
            </h2>
            <ul className="grid-products" role="list">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
