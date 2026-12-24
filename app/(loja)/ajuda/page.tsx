import type { Metadata } from 'next';
import { PaginaAjuda } from '@/components/store/PaginaAjuda';
import { read } from '@/lib/data/repository';
import { textosDaAjuda } from '@/lib/services/textos';

export const metadata: Metadata = {
  title: 'Ajuda',
  description: 'Perguntas frequentes e atendimento da Bossa.',
  alternates: { canonical: '/ajuda' },
};

export default async function AjudaPage() {
  const textos = await read((s) => textosDaAjuda(s));
  return <PaginaAjuda {...textos} />;
}
