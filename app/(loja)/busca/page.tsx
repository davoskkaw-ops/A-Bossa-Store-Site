import type { Metadata } from 'next';
import Link from 'next/link';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';
import { catalogOptions, readCatalogQuery } from '@/components/store/catalog-params';
import { categoryLabel } from '@/components/store/labels';
import { suggestedCorrection, suggestionsFor } from '@/lib/domain/catalog';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Busca',
  description: 'Busque peças, marcas e categorias na Bossa.',
  robots: { index: false, follow: true },
};

export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  const { q } = readCatalogQuery(params);
  const categories = catalogOptions(products).categories;

  if (!q) {
    return (
      <section className="section container" aria-labelledby="busca-titulo">
        <p className="eyebrow">Busca</p>
        <h1 id="busca-titulo" className="h1">
          O que você procura?
        </h1>
        <p className="lead">Digite um produto, uma marca ou uma categoria no campo da busca.</p>
        <p className="eyebrow">Sugestões</p>
        <div className="chips" style={{ marginBottom: 24 }}>
          {categories.map((c) => (
            <Link key={c} href={`/busca?q=${encodeURIComponent(categoryLabel(c))}`} className="chip">
              {categoryLabel(c)}
            </Link>
          ))}
        </div>
        <Link href="/busca" className="btn btn--ghost">
          Limpar filtros
        </Link>
      </section>
    );
  }

  const suggestions = suggestionsFor(products, q);
  const correction = suggestedCorrection(products, q);

  return (
    <CatalogPage
      base="/busca"
      backHref="/roupas"
      eyebrow="Busca"
      title={`Resultados para “${q}”`}
      products={products}
      params={params}
      banner={
        correction && correction !== q ? (
          <p className="notice" role="status">
            Você quis dizer{' '}
            <Link href={`/busca?q=${encodeURIComponent(correction)}`}>{correction}</Link>? A busca continua com “{q}”.
          </p>
        ) : null
      }
      emptyExtra={
        <>
        {correction && correction !== q ? (
          <p className="notice" role="status">
            Você quis dizer{' '}
            <Link href={`/busca?q=${encodeURIComponent(correction)}`}>{correction}</Link>? A busca continua com “{q}”.
          </p>
        ) : null}
        {suggestions.length > 0 ? (
          <div className={styles.suggestBlock}>
            <p className="hint">Você quis dizer:</p>
            <div className="chips">
              {suggestions.map((s) => (
                <Link key={s} href={`/busca?q=${encodeURIComponent(s)}`} className="chip">
                  {s}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
        </>
      }
    />
  );
}
