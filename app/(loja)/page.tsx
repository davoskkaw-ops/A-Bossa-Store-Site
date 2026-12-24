import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/lib/data/repository';
import { BRAND } from '@/lib/config/brand';
import { HeroSequence, type HeroItem } from '@/components/store/HeroSequence';
import { LookExplorer, type LookView } from '@/components/store/LookExplorer';
import { toProductView } from '@/components/store/product-options';
import { FotoDirigida, fotoInfo } from '@/components/ui/Foto';
import { fotoRecorte, srcPrincipal } from '@/lib/domain/fotos';
import { posicaoFotoDe } from '@/lib/domain/framing';
import styles from '@/components/store/home.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Bossa · Moda, relógios, perfumes e acessórios' },
  description: BRAND.tagline,
  alternates: { canonical: '/' },
};

/** Largura dividida pela altura de uma foto do conjunto gerado. Foto enviada pelo painel usa a proporção indicada. */
function proporcaoDe(src: string, padrao: number): number {
  const info = fotoInfo(src);
  return info ? info.w / info.h : padrao;
}

export default async function HomePage() {
  const { heroes, looks } = await read((s) => {
    const published = (id: string) => s.products.find((p) => p.id === id && p.status === 'publicado');

    // Abertura: até quatro momentos, na ordem da gestão. Momento sem recorte fotográfico não entra.
    const heroes: HeroItem[] = s.hero
      .filter((h) => h.published)
      .sort((a, b) => a.order - b.order)
      .flatMap((h) => {
        const p = published(h.productId);
        if (!p) return [];
        const src = h.src ?? fotoRecorte(p.images)?.src ?? srcPrincipal(p.images);
        if (!src) return [];
        return [
          {
            id: h.id,
            name: p.name,
            slug: p.slug,
            alt: h.alt || p.name,
            src,
            proporcao: proporcaoDe(src, 0.8),
            escala: h.escala ?? 1,
            fundeBase: h.fundeBase === true,
            recorte: posicaoFotoDe(h.objectPosition),
          },
        ];
      })
      .slice(0, 4);

    const looks: LookView[] = s.looks
      .filter((l) => l.published && l.src)
      .sort((a, b) => a.order - b.order)
      .map((l) => ({
        id: l.id,
        title: l.title,
        alt: l.alt,
        src: l.src as string,
        proporcao: proporcaoDe(l.src as string, 0.42),
        corpoInteiro: l.corpoInteiro !== false,
        frame: l.frame,
        frameMobile: l.frameMobile,
        hotspots: l.hotspots.flatMap((h) => {
          const p = published(h.productId);
          return p ? [{ n: h.n, x: h.x, y: h.y, mobile: h.mobile, thumb: h.thumb, product: toProductView(p) }] : [];
        }),
      }))
      .filter((l) => l.hotspots.length > 0);

    return { heroes, looks };
  });

  return (
    <>
      <h1 className="sr-only">Bossa</h1>

      <HeroSequence items={heroes} />

      <section id="a-bossa" className={styles.faixa} aria-labelledby="titulo-a-bossa">
        <FotoDirigida
          estreita="/fotos/home/a-bossa-retrato"
          ampla="/fotos/home/a-bossa"
          corte={640}
          alt="Homem de camisa de linho clara, com relógio de pulseira de couro, apoia o rosto na mão"
          className={styles.faixaFoto}
        />
        <div className={styles.faixaTexto}>
          <h2 id="titulo-a-bossa" className={styles.faixaTitulo}>
            A Bossa
          </h2>
          <p className={styles.faixaLead}>{BRAND.tagline}</p>
          <Link href="/sobre" className={styles.faixaLink}>
            Sobre a marca
          </Link>
        </div>
      </section>

      {looks.length > 0 ? <LookExplorer looks={looks} /> : null}
    </>
  );
}
