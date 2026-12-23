import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/lib/data/repository';
import { BRAND } from '@/lib/config/brand';
import { ProductArt } from '@/components/ui/ProductArt';
import { HeroSequence, type HeroItem } from '@/components/store/HeroSequence';
import { LookExplorer, type LookView } from '@/components/store/LookExplorer';
import { toProductView } from '@/components/store/product-options';
import { posicaoFotoDe } from '@/lib/domain/framing';
import { categoryLabel } from '@/components/store/labels';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Bossa · Moda, relógios, perfumes e acessórios' },
  description: BRAND.tagline,
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const { heroes, looks } = await read((s) => {
    const published = (id: string) => s.products.find((p) => p.id === id && p.status === 'publicado');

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
            objectPosition: posicaoFotoDe(h.objectPosition),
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
        frame: l.frame,
        frameMobile: l.frameMobile,
        hotspots: l.hotspots.flatMap((h) => {
          const p = published(h.productId);
          return p ? [{ n: h.n, x: h.x, y: h.y, mobile: h.mobile, product: toProductView(p) }] : [];
        }),
      }))
      .filter((l) => l.hotspots.length > 0);

    return { heroes, looks };
  });

  return (
    <>
      <h1 className="sr-only">Bossa</h1>

      <HeroSequence items={heroes} />

      <section className={`section container ${styles.about}`} aria-labelledby="sobre-bossa">
        <div className={styles.aboutGrid}>
          <div className={styles.aboutMedia}>
            <ProductArt art="camisa" tone="marfim" />
          </div>
          <div className={styles.aboutText}>
            <h2 id="sobre-bossa" className="h2">
              A Bossa
            </h2>
            <p className="lead">{BRAND.tagline}</p>
            <p>
              Roupas femininas, masculinas e unissex, com relógios, perfumes e acessórios para completar cada look.
              As peças aparecem com cor, tamanho e estoque de cada variante.
            </p>
            <div>
              <Link href="/sobre" className="btn">
                Sobre a marca
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="looks" className="section container" aria-labelledby="titulo-looks">
        <h2 id="titulo-looks" className="h2">
          Looks
        </h2>
        <p className="muted">Toque nos números sobre a foto para ver cada peça.</p>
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
