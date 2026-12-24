// Prévia da vitrine antes da publicação: a página inicial inteira com os rascunhos da abertura e dos looks.
// Fica no grupo (loja) para usar o cabeçalho e as medidas da loja, e em /admin porque só a gestão pode ver.
import type { Metadata } from 'next';
import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import cls from '@/components/admin/admin.module.css';
import { PaginaInicial } from '@/components/store/PaginaInicial';
import { montarVitrine } from '@/components/store/vitrine';
import { read } from '@/lib/data/repository';

export const metadata: Metadata = { title: 'Prévia da vitrine', robots: { index: false, follow: false } };

export default async function PreviaDaVitrine({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  await exigirGestao();
  const { look } = await searchParams;
  const { heroes, looks, temRascunho } = await read((s) => ({
    ...montarVitrine(s, { rascunhos: true, look }),
    temRascunho: !!s.heroDraft || s.looks.some((l) => l.draft || (l.id === look && !l.published)),
  }));
  return (
    <>
      <p className={cls.faixaDaPrevia}>
        <span>{temRascunho ? 'Prévia do rascunho. Só a gestão vê esta página.' : 'Não há rascunho salvo: esta é a página que está na loja.'}</span>
        <Link href={look ? `/admin/vitrine/looks/${encodeURIComponent(look)}` : '/admin/vitrine'}>Voltar à edição</Link>
      </p>
      <PaginaInicial heroes={heroes} looks={looks} lookInicial={look} />
    </>
  );
}
