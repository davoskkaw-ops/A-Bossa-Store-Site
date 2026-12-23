import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Mulheres',
  description: 'Roupas para mulheres e peças unissex da Bossa.',
  alternates: { canonical: '/mulheres' },
};

export default async function MulheresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  return (
    <CatalogPage
      base="/mulheres"
      eyebrow="Roupas"
      title="Mulheres"
      intro="Roupas femininas e peças unissex, com o mesmo cadastro e estoque."
      department="feminino"
      products={products}
      params={params}
    />
  );
}
