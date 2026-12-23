import type { Metadata } from 'next';
import { CatalogPage } from '@/components/store/CatalogPage';
import { loadPublishedProducts } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Masculino',
  description: 'Roupas masculinas e unissex da Bossa, com filtros por tipo, tamanho, cor, faixa de preço e disponibilidade.',
  alternates: { canonical: '/masculino' },
};

export default async function MasculinoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  return (
    <CatalogPage
      base="/masculino"
      eyebrow="Catálogo"
      title="Masculino"
      intro="Roupas masculinas e peças unissex, com estoque por variante."
      department="masculino"
      products={products}
      params={params}
    />
  );
}
