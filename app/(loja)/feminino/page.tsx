import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Feminino',
  description: 'Roupas femininas e unissex da Bossa, com filtros por tipo, tamanho, cor, faixa de preço e disponibilidade.',
  alternates: { canonical: '/feminino' },
};

export default async function FemininoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  return (
    <CatalogPage
      base="/feminino"
      eyebrow="Catálogo"
      title="Feminino"
      intro="Roupas femininas e peças unissex, com estoque por variante."
      department="feminino"
      products={products}
      params={params}
    />
  );
}
