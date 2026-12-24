import type { Metadata } from 'next';
import { read } from '@/lib/data/repository';
import { BRAND } from '@/lib/config/brand';
import { PaginaInicial } from '@/components/store/PaginaInicial';
import { montarVitrine } from '@/components/store/vitrine';

export const metadata: Metadata = {
  title: { absolute: 'Bossa · Moda, relógios, perfumes e acessórios' },
  description: BRAND.tagline,
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const { heroes, looks } = await read((s) => montarVitrine(s));
  return <PaginaInicial heroes={heroes} looks={looks} />;
}
