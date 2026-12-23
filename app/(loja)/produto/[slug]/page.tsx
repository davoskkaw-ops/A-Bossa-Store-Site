import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { BRAND } from '@/lib/config/brand';
import { categoryLabel, DEPARTMENT_LABEL } from '@/components/store/labels';
import { ProductCard } from '@/components/store/ProductCard';
import { ProductPdp } from '@/components/store/ProductPdp';
import { RecentlyViewed, type RecentItem } from '@/components/store/RecentlyViewed';
import { ProductArt } from '@/components/ui/ProductArt';
import { toProductView } from '@/components/store/product-options';
import {
  loadFavoriteIds,
  loadLooksWithProduct,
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

  const [user, settings, all, looks] = await Promise.all([
    getSessionUser(),
    loadStoreSettings(),
    loadPublishedProducts(),
    loadLooksWithProduct(product.id),
  ]);
  const favoriteIds = user ? await loadFavoriteIds(user.id) : [];
  const view = toProductView(product);
  // Só dados de vitrine vão ao navegador para "Vistos recentemente" (sem custo nem estoque interno).
  const recentItems: RecentItem[] = all.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    priceCents: p.priceCents,
    art: p.images[0]?.art ?? 'acessorio',
    categoryLabel: categoryLabel(p.category),
  }));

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
              <Link href={product.department === 'complementos' ? '/complementos' : product.unisex ? '/roupas' : product.department === 'feminino' ? '/mulheres' : '/homens'}>
                {product.department === 'complementos' ? 'Complementos' : product.unisex ? 'Roupas' : DEPARTMENT_LABEL[product.department]}
              </Link>
            </li>
            <li aria-current="page">{product.name}</li>
          </ol>
        </nav>

        <ProductPdp
          product={view}
          threshold={settings.lowStockThreshold}
          isLoggedIn={!!user}
          favorited={favoriteIds.includes(product.id)}
        />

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
            {product.fit ? (
              <div>
                <h3 className="h3">Caimento</h3>
                <p>{product.fit}</p>
              </div>
            ) : null}
            <div>
              <h3 className="h3">Cuidados</h3>
              <p>{product.care}</p>
            </div>
          </div>
          {product.fit ? null : <p className="hint">Caimento: informação ainda não cadastrada para esta peça.</p>}
          <div>
            <h3 id="guia-medidas" className="h3">Guia de medidas</h3>
            <p>
              Meça uma peça que já veste bem e compare com o tamanho escolhido. Ombro a ombro, tórax e comprimento
              ajudam a decidir. Se a medida da peça ainda não estiver cadastrada, o painel sinaliza a falta.
            </p>
          </div>
        </section>

        {looks.length > 0 ? (
          <section className={styles.related} aria-labelledby="combinacoes">
            <h2 id="combinacoes" className="h3">
              Combinações
            </h2>
            <ul className="grid-products" role="list">
              {looks.map((l) => (
                <li key={l.id}>
                  <Link href="/" className="product-card">
                    <div className="product-card__media">
                      <ProductArt art={l.art} alt={l.alt} />
                    </div>
                    <h3 className="product-card__name">{l.title}</h3>
                    <p className="product-card__cat muted">Peça {l.hotspotNumber} do look</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <RecentlyViewed currentSlug={product.slug} items={recentItems} />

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
