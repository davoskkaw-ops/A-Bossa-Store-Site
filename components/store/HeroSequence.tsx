'use client';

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
  src?: string;
}

function indexFor(progress: number, n: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor(progress + 0.0001)));
}

function itemStyle(i: number, progress: number, current: boolean, reduced: boolean): CSSProperties {
  if (reduced) {
    return { opacity: current ? 1 : 0, transform: 'none', zIndex: current ? 2 : 1 };
  }
  const d = progress - i;
  if (d >= 0) {
    const out = Math.min(1, d);
    return { opacity: 1 - out, transform: `translateY(${-6 * out}vh)`, zIndex: current ? 2 : 1 };
  }
  const enter = Math.max(0, 1 + d);
  return { opacity: enter, transform: `translateY(${6 * (1 - enter)}vh)`, zIndex: current ? 2 : 1 };
}

export function HeroSequence({ items }: { items: HeroItem[] }) {
  const n = Math.max(1, items.length);
  const sectionRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);
  const index = indexFor(progress, n);
  const active = items[index];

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
      const stage = Math.max(1, window.innerHeight);
      const scrolled = -el.getBoundingClientRect().top;
      const next = Math.min(n, Math.max(0, scrolled / stage));
      setProgress(Math.round(next * 1000) / 1000);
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

  function goTo(i: number) {
    const el = sectionRef.current;
    if (!el) return;
    const top = el.offsetTop + i * window.innerHeight;
    window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
  }

  return (
    <section
      ref={sectionRef}
      className={styles.hero}
      style={{ height: `calc(100vh * ${n + 1})` }}
      aria-label="Abertura"
    >
      <div className={styles.heroStage} style={{ height: '100vh' }}>
        <p className={styles.heroMonument} data-hero-monument aria-hidden="true">
          BOSSA
        </p>

        {items.length === 0 ? <p className={styles.heroEmpty}>Peças em destaque em breve.</p> : null}

        {items.map((item, i) => {
          const current = i === index;
          return (
            <div
              key={item.id}
              className={styles.heroItem}
              style={itemStyle(i, progress, current, reduced)}
              aria-hidden={current ? undefined : true}
              inert={!current}
            >
              <Link
                href={`/produto/${item.slug}`}
                className={styles.heroLink}
                tabIndex={current ? undefined : -1}
                aria-label={`Ver ${item.name}`}
              >
                <div className={styles.heroArt}>
                  <ProductArt art={item.art} alt={item.alt} src={item.src} ajuste="caber" />
                </div>
              </Link>
            </div>
          );
        })}

        {active ? (
          <div className={styles.heroCaption}>
            <p className={styles.heroName}>{active.name}</p>
            <p className="price">{formatBRL(active.priceCents)}</p>
            <Link href={`/produto/${active.slug}`} className="btn btn--primary">
              Ver peças
            </Link>
          </div>
        ) : null}

        <a href="#colecao" className={styles.heroSkip}>
          Ir para a coleção
        </a>

        {reduced && items.length > 1 ? (
          <div className={styles.heroControls}>
            <button type="button" className="btn" onClick={() => goTo(Math.max(0, index - 1))} disabled={index === 0}>
              Peça anterior
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => goTo(Math.min(items.length - 1, index + 1))}
              disabled={index === items.length - 1}
            >
              Próxima peça
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
