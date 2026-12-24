import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Voltar } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { srcPrincipal } from '@/lib/domain/fotos';
import styles from '../../../admin.module.css';
import { LookEditor } from '@/components/admin/LookEditor';
import { read } from '@/lib/data/repository';
import { temVersaoAnterior, textoAuditoria, ultimaReposicao } from '@/lib/services/admin-catalog';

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
        src: look.src,
        published: look.published,
        hotspots: look.hotspots.map((h) => ({ ...h, mobile: h.mobile ? { ...h.mobile } : undefined })),
        frame: look.frame ? { ...look.frame } : undefined,
        frameMobile: look.frameMobile ? { ...look.frameMobile } : undefined,
      },
      produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status, src: srcPrincipal(p.images) })),
      historico: s.audit
        .filter((e) => e.text.startsWith(`Look ${look.id}:`))
        .slice(-10)
        .reverse()
        .map((e) => ({ at: e.at, actor: e.actor, text: textoAuditoria(e.text).replace(`Look ${look.id}: `, '') })),
      temVersao: temVersaoAnterior(s, `Look ${look.id}:`),
      reposicao: ultimaReposicao(s, `Look ${look.id}:`),
    };
  });
  if (!v) notFound();

  return (
    <>
      <Voltar href="/admin/vitrine">Vitrine</Voltar>
      <PageHead titulo={v.look.title} texto="Toque na foto para marcar uma peça. As posições também podem ser ajustadas pelos campos.">
        <Badge tom={v.look.published ? 'ok' : 'neutro'}>{v.look.published ? 'Publicado' : 'Rascunho'}</Badge>
      </PageHead>
      <LookEditor look={v.look} produtos={v.produtos} temVersao={v.temVersao} reposicao={v.reposicao} />
      <section className={styles.secao} aria-labelledby="historico-look">
        <h2 id="historico-look">Histórico</h2>
        {v.historico.length === 0 ? <p style={{ margin: 0 }}>Nenhuma alteração registrada.</p> : (
          <ol className={styles.history}>
            {v.historico.map((e, i) => <li key={`${e.at}-${i}`}><time dateTime={e.at}>{dataHora(e.at)}, {e.actor}</time>{e.text}</li>)}
          </ol>
        )}
      </section>
    </>
  );
}
