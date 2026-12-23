import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/lib/data/repository';
import { BRAND } from '@/lib/config/brand';
import { HOME_PNG } from '@/lib/config/media';
import { HeroSequence, type HeroItem } from '@/components/store/HeroSequence';
import { LookExplorer, type LookView } from '@/components/store/LookExplorer';
import { toProductView } from '@/components/store/product-options';
import { categoryLabel } from '@/components/store/labels';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Bossa · Loja de moda' },
  description: BRAND.tagline,
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const { heroes, looks, families } = await read((s) => {
    const published = (id: string) => s.products.find((p) => p.id === id && p.status === 'publicado');
    const publishedProducts = s.products.filter((p) => p.status === 'publicado');

    const heroes: HeroItem[] = s.hero
      .filter((h) => h.published)
      .sort((a, b) => a.order - b.order)
      .flatMap((h) => {
        const p = published(h.productId);
        if (!p) return [];
        return [
          {
            id: h.id,
            name: p.name,
            slug: p.slug,
            priceCents: p.priceCents,
            category: categoryLabel(p.category),
            art: p.images[0]?.art ?? 'acessorio',
            alt: h.alt,
            src: p.images[0]?.src,
          },
        ];
      })
      .slice(0, 4);

    const looks: LookView[] = s.looks
      .filter((l) => l.published)
      .sort((a, b) => a.order - b.order)
      .map((l) => ({
        id: l.id,
        title: l.title,
        alt: l.alt,
        art: l.art,
        src: l.src,
        frame: l.frame,
        frameMobile: l.frameMobile,
        hotspots: l.hotspots.flatMap((h) => {
          const p = published(h.productId);
          return p ? [{ n: h.n, x: h.x, y: h.y, mobile: h.mobile, product: toProductView(p) }] : [];
        }),
      }))
      .filter((l) => l.hotspots.length > 0);

    const families = {
      relogios: publishedProducts.some((p) => p.category === 'relogio'),
      perfumes: publishedProducts.some((p) => p.category === 'perfume'),
      acessorios: publishedProducts.some((p) => p.department === 'complementos' && p.category !== 'relogio' && p.category !== 'perfume'),
    };

    return { heroes, looks, families };
  });

  return (
    <>
      <h1 className="sr-only">Bossa, loja de moda</h1>

      <HeroSequence items={heroes} />

      <section id="colecao" className={`section container ${styles.moda}`} aria-labelledby="moda-titulo">
        <div className={styles.modaGrid}>
          <div className={styles.modaMedia}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HOME_PNG.moda} alt="Camisa de linho em cenário de demonstração" width={1400} height={1600} />
          </div>
          <div>
            <h2 id="moda-titulo" className="h2">
              Moda
            </h2>
            <p className="lead">Roupas para vestir e combinar. Escolha o caminho.</p>
            <div className={styles.modaLinks}>
              <Link href="/mulheres" className="btn btn--primary">
                Mulheres
              </Link>
              <Link href="/homens" className="btn">
                Homens
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={`section container ${styles.complementos}`} aria-labelledby="complementos-titulo">
        <h2 id="complementos-titulo" className="h2">
          Complementos
        </h2>
        <div className={styles.compGrid}>
          {families.relogios ? (
            <Link href="/complementos?categoria=relogio" className={styles.compCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={HOME_PNG.relogio} alt="" width={900} height={1200} />
              <span>Relógios</span>
            </Link>
          ) : null}
          {families.perfumes ? (
            <Link href="/complementos?categoria=perfume" className={styles.compCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={HOME_PNG.perfume} alt="" width={900} height={1200} />
              <span>Perfumes</span>
            </Link>
          ) : null}
          {families.acessorios ? (
            <Link href="/complementos?categoria=acessorio" className={styles.compCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={HOME_PNG.acessorio} alt="" width={900} height={1200} />
              <span>Acessórios</span>
            </Link>
          ) : null}
        </div>
      </section>

      <section className={`section container ${styles.about}`} aria-labelledby="sobre-bossa">
        <div className={styles.aboutGrid}>
          <div className={styles.aboutMedia}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HOME_PNG.sobre} alt="Blazer de linho em cenário de demonstração" width={1200} height={1500} />
          </div>
          <div className={styles.aboutText}>
            <h2 id="sobre-bossa" className="h2">
              Sobre a Bossa
            </h2>
            <p className="lead">{BRAND.tagline}</p>
            <p>A loja vende roupas e complementos. Cada look mostra as peças que podem ser compradas em separado.</p>
            <div>
              <Link href="/sobre" className="btn">
                Sobre a Bossa
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="looks" className="section container" aria-labelledby="titulo-looks">
        <h2 id="titulo-looks" className="h2">
          Look
        </h2>
        <p className="muted">Toque no número da peça na foto ou na lista. Só entra na sacola o que você escolher.</p>
        {looks.length > 0 ? (
          <LookExplorer looks={looks} />
        ) : (
          <p className="notice" role="status">
            Nenhum look publicado no momento.
          </p>
        )}
      </section>
    </>
  );
}
