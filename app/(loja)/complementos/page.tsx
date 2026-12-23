import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Complementos',
  description: 'Relógios, perfumes, bolsas e acessórios da Bossa para completar o look.',
  alternates: { canonical: '/complementos' },
};

export default async function ComplementosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  return (
    <CatalogPage
      base="/complementos"
      eyebrow="Catálogo"
      title="Complementos"
      intro="Relógios, perfumes e acessórios. Unissex aparece nos filtros aplicáveis, com um único estoque."
      department="complementos"
      products={products}
      params={params}
    />
  );
}
