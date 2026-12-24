import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, Miniatura, PageHead } from '@/components/admin/ui';
import { HeroEditor } from '@/components/admin/HeroEditor';
import { avisosLook } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { fotoRecorte, srcPrincipal } from '@/lib/domain/fotos';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { posicaoFotoDe } from '@/lib/domain/framing';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Vitrine' };

export default async function Vitrine() {
  await exigirGestao();
  const dados = await read((s) => ({
    momentos: [...s.hero]
      .sort((a, b) => a.order - b.order)
      .map((h) => ({
        id: h.id,
        productId: h.productId,
        src: h.src,
        productName: s.products.find((p) => p.id === h.productId)?.name ?? 'Produto removido',
        alt: h.alt,
        publicado: h.published,
        titulo: h.title ?? '',
        subtitulo: h.subtitle ?? '',
        enquadramento: posicaoFotoDe(h.objectPosition),
      })),
    produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status, src: fotoRecorte(p.images)?.src ?? srcPrincipal(p.images) })),
    looks: s.looks.map((l) => ({
      id: l.id,
      title: l.title,
      src: l.src,
      alt: l.alt,
      publicado: l.published,
      numeros: l.hotspots.length,
      avisos: avisosLook(l.hotspots, s.products).length,
    })),
  }));

  return (
    <>
      <PageHead titulo="Vitrine" />

      <section aria-labelledby="abertura-titulo" className={styles.secao} style={{ marginTop: 0 }}>
        <h2 id="abertura-titulo">Abertura</h2>
        <HeroEditor momentos={dados.momentos} produtos={dados.produtos} />
      </section>

      <section aria-labelledby="looks-titulo" className={styles.secao}>
        <h2 id="looks-titulo">Looks</h2>
        <ul className={styles.looks}>
          {dados.looks.map((l) => (
            <li key={l.id}>
              <Link href={`/admin/vitrine/looks/${l.id}`} className={styles.look}>
                {l.src ? <FotoPeca src={l.src} alt={l.alt} proporcao="3 / 4" sizes="(min-width: 1180px) 22vw, 45vw" /> : <Miniatura />}
                <span>
                  <span className={styles.pecaNome}>{l.title}</span>
                  <span className={styles.sub}>{l.numeros} {l.numeros === 1 ? 'peça marcada' : 'peças marcadas'}</span>
                </span>
                <span className={styles.selos}>
                  <Badge tom={l.publicado ? 'ok' : 'neutro'}>{l.publicado ? 'Publicado' : 'Rascunho'}</Badge>
                  {l.avisos > 0 ? <Badge tom="alerta">{l.avisos} {l.avisos === 1 ? 'aviso' : 'avisos'}</Badge> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
