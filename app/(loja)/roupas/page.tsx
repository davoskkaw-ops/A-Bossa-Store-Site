import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Roupas',
  description: 'Roupas da Bossa para mulheres e homens, inclusive peças unissex.',
  alternates: { canonical: '/roupas' },
};

export default async function RoupasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  const roupas = products.filter((p) => p.department !== 'complementos');
  return (
    <CatalogPage
      base="/roupas"
      eyebrow="Moda"
      title="Roupas"
      intro="Camisas, calças, vestidos e peças de sobreposição. Unissex aparece uma única vez nesta lista."
      products={roupas}
      params={params}
    />
  );
}
