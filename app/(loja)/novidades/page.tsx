import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Novidades',
  description: 'As peças mais recentes da Bossa.',
  alternates: { canonical: '/novidades' },
};

export default async function NovidadesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  return (
    <CatalogPage
      base="/novidades"
      eyebrow="Catálogo"
      title="Novidades"
      intro="As peças que chegaram mais recentemente."
      department="novidades"
      products={products}
      params={params}
    />
  );
}
