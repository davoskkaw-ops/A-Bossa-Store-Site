import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Homens',
  description: 'Roupas para homens e peças unissex da Bossa.',
  alternates: { canonical: '/homens' },
};

export default async function HomensPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  return (
    <CatalogPage
      base="/homens"
      eyebrow="Roupas"
      title="Homens"
      intro="Roupas masculinas e peças unissex, com o mesmo cadastro e estoque."
      department="masculino"
      products={products}
      params={params}
    />
  );
}
