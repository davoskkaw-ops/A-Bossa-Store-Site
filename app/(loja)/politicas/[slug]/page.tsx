import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PaginaPolitica } from '@/components/store/PaginaPolitica';
import { read } from '@/lib/data/repository';
import { isPolicySlug } from '@/lib/domain/textos-padrao';
import { POLITICAS, publicado } from '@/lib/services/textos';

type Params = Promise<{ slug: string }>;

const politicasDaLoja = () => read((s) => publicado(s, POLITICAS).politicas);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isPolicySlug(slug)) return { title: 'Página não encontrada', robots: { index: false } };
  const page = (await politicasDaLoja())[slug];
  return {
    title: page.title,
    description: page.paragraphs[0].slice(0, 160),
    alternates: { canonical: `/politicas/${slug}` },
  };
}

export default async function PoliticaPage({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isPolicySlug(slug)) notFound();
  return <PaginaPolitica slug={slug} politicas={await politicasDaLoja()} />;
}
