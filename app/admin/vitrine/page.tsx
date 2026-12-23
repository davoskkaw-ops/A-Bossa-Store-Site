import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead } from '@/components/admin/ui';
import { HeroEditor } from '@/components/admin/HeroEditor';
import { avisosLook } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { posicaoFotoDe } from '@/lib/domain/framing';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Vitrine e looks' };

export default async function Vitrine() {
  await exigirGestao();
  const dados = await read((s) => ({
    momentos: [...s.hero]
      .sort((a, b) => a.order - b.order)
      .map((h) => ({
        id: h.id,
        productId: h.productId,
        productName: s.products.find((p) => p.id === h.productId)?.name ?? 'Produto removido',
        alt: h.alt,
        publicado: h.published,
        titulo: h.title ?? '',
        subtitulo: h.subtitle ?? '',
        enquadramento: posicaoFotoDe(h.objectPosition),
      })),
    produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status })),
    looks: s.looks.map((l) => ({
      id: l.id,
      title: l.title,
      publicado: l.published,
      numeros: l.hotspots.length,
      avisos: avisosLook(l.hotspots, s.products).length,
    })),
  }));

  return (
    <>
      <PageHead titulo="Vitrine e looks" texto="Ordem da abertura (quatro momentos) e looks numerados. Nada publica sem a regra de publicação ligada." />

      <section aria-labelledby="abertura-titulo">
        <h2 id="abertura-titulo" className="h2" style={{ fontSize: 30, marginBottom: 12 }}>Abertura</h2>
        <HeroEditor momentos={dados.momentos} produtos={dados.produtos} />
      </section>

      <section aria-labelledby="looks-titulo" className={styles.section}>
        <h2 id="looks-titulo" className="h2" style={{ fontSize: 30, marginBottom: 12 }}>Looks</h2>
        <ul className={styles.stack} style={{ listStyle: 'none', padding: 0 }}>
          {dados.looks.map((l) => (
            <li key={l.id} className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
              <span>
                <Link href={`/admin/vitrine/looks/${l.id}`}><strong>{l.title}</strong></Link>
                <span className="muted" style={{ display: 'block', fontSize: 14 }}>{l.numeros} número(s)</span>
              </span>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Badge tom={l.publicado ? 'ok' : 'neutro'}>{l.publicado ? 'Publicado' : 'Rascunho'}</Badge>
                {l.avisos > 0 ? <Badge tom="alerta">{l.avisos} aviso(s)</Badge> : null}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
