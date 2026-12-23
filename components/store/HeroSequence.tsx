'use client';

// Abertura: "BOSSA" ao fundo e um produto por vez, trocado pela rolagem nativa (sem temporizador,
// setas, miniaturas ou indicadores). Com movimento reduzido, a troca é direta, sem deslocamento.
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ProductArt } from '@/components/ui/ProductArt';
import { formatBRL } from '@/lib/domain/money';
import type { ArtKind } from '@/lib/data/types';
import styles from './store.module.css';

export interface HeroItem {
  id: string;
  name: string;
  slug: string;
  priceCents: number;
  category: string;
  art: ArtKind;
  alt: string;
}

/** Altura do cabeçalho fixo (globals.css: .site-header__inner, min-height 84px). */
const HEADER_PX = 84;

type ItemState = 'atual' | 'passou' | 'proximo';

function itemStyle(state: ItemState, reduced: boolean): CSSProperties {
  const current = state === 'atual';
  if (reduced) {
    return { opacity: current ? 1 : 0, transform: 'none', transition: 'none', zIndex: current ? 2 : 1 };
  }
  if (current) return { opacity: 1, transform: 'translateY(0)', zIndex: 2 };
  if (state === 'passou') return { opacity: 0, transform: 'translateY(-8vh)', zIndex: 1 };
  return { opacity: 0, transform: 'translateY(8vh)', zIndex: 1 };
}

export function HeroSequence({ items }: { items: HeroItem[] }) {
  const n = Math.max(1, items.length);
  const sectionRef = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReduced(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);

    let frame = 0;
    const update = () => {
      frame = 0;
      const el = sectionRef.current;
      if (!el) return;
      const stage = Math.max(1, window.innerHeight - HEADER_PX);
      const scrolled = -el.getBoundingClientRect().top;
      const next = Math.min(n - 1, Math.max(0, Math.floor(scrolled / stage + 0.0001)));
      setIndex(next);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      mq.removeEventListener('change', syncMotion);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [n]);

  return (
    <section
      ref={sectionRef}
      className={styles.hero}
      style={{ height: `calc((100vh - ${HEADER_PX}px) * ${n})` }}
      aria-label="Abertura"
    >
      <div className={styles.heroStage} style={{ height: `calc(100vh - ${HEADER_PX}px)` }}>
        <p className={styles.heroMonument} aria-hidden="true">
          BOSSA
        </p>

        {items.length === 0 ? (
          <p className={styles.heroEmpty}>Peças em destaque em breve.</p>
        ) : null}

        {items.map((item, i) => {
          const state: ItemState = i === index ? 'atual' : i < index ? 'passou' : 'proximo';
          const current = state === 'atual';
          return (
            <div
              key={item.id}
              className={styles.heroItem}
              style={itemStyle(state, reduced)}
              aria-hidden={current ? undefined : true}
              inert={!current}
            >
              <div className={styles.heroArt}>
                <ProductArt art={item.art} alt={item.alt} />
              </div>
              <div className={styles.heroCaption}>
                <p className="eyebrow">{item.category}</p>
                <p className={styles.heroName}>{item.name}</p>
                <p className="price">{formatBRL(item.priceCents)}</p>
                <Link href={`/produto/${item.slug}`} className="btn btn--small" tabIndex={current ? undefined : -1}>
                  Ver peça
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
