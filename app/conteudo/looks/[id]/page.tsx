import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LookEditor } from '@/components/admin/LookEditor';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { temVersaoAnterior } from '@/lib/services/admin-catalog';

export const metadata = { title: 'Editor de look' };

export default async function EditorLookConteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole(['estudio', 'gestao'], `/conteudo/looks/${id}`);
  const v = await read((s) => {
    const look = s.looks.find((l) => l.id === id);
    if (!look) return null;
    return {
      look: {
        id: look.id,
        title: look.title,
        alt: look.alt,
        art: look.art,
        published: look.published,
        hotspots: look.hotspots.map((h) => ({ ...h, mobile: h.mobile ? { ...h.mobile } : undefined })),
        frame: look.frame ? { ...look.frame } : undefined,
        frameMobile: look.frameMobile ? { ...look.frameMobile } : undefined,
      },
      produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status })),
      temVersao: temVersaoAnterior(s, `Look ${look.id}:`),
    };
  });
  if (!v) notFound();

  return (
    <>
      <p>
        <Link href="/conteudo/looks">← Looks</Link>
      </p>
      <h1 className="h1">Look: {v.look.title}</h1>
      <p>Clique na foto para criar um número, vincule o produto e ajuste a posição no celular.</p>
      <LookEditor look={v.look} produtos={v.produtos} temVersao={v.temVersao} />
    </>
  );
}
