import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { PageHead } from '@/components/admin/ui';
import { LookEditor } from '@/components/admin/LookEditor';
import { read } from '@/lib/data/repository';
import { temVersaoAnterior } from '@/lib/services/admin-catalog';

export const metadata = { title: 'Editor de look' };

export default async function EditorLook({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await exigirGestao();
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
      <p style={{ margin: '0 0 8px' }}><Link href="/admin/vitrine">← Vitrine e looks</Link></p>
      <PageHead titulo={`Look: ${v.look.title}`} texto="Toque na imagem para criar um número e vincular o produto. Ajuste o enquadramento e a posição no celular pelos campos, que também servem ao teclado." />
      <LookEditor look={v.look} produtos={v.produtos} temVersao={v.temVersao} />
    </>
  );
}
