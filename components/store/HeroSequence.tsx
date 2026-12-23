'use client';

// Abertura: "BOSSA" ao fundo e um produto por vez, trocado pela rolagem nativa (sem temporizador,
// setas, miniaturas ou indicadores). Com movimento reduzido, a troca é direta, sem deslocamento.
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ProductArt } from '@/components/ui/ProductArt';
import { formatBRL } from '@/lib/domain/money';
import { objectPositionCss } from '@/lib/domain/framing';
import type { ArtKind, PosicaoFoto } from '@/lib/data/types';
import styles from './store.module.css';

export interface HeroItem {
  id: string;
  name: string;
  slug: string;
  priceCents: number;
  category: string;
  art: ArtKind;
  alt: string;
  /** Foco da foto por tela (object-position), em percentual. */
  objectPosition: PosicaoFoto;
}

/** Altura do cabeçalho fixo (globals.css: .site-header__inner, min-height 84px). */
const HEADER_PX = 84;

/** Variáveis de foco da foto: uma para o computador e outra para o celular (consumidas em store.module.css). */
function fotoStyle(p: PosicaoFoto): CSSProperties {
  return {
    ['--foto-desktop' as string]: objectPositionCss(p.desktop),
    ['--foto-movel' as string]: objectPositionCss(p.mobile),
  } as CSSProperties;
}

/** Índice do item atual para um progresso fracionário (0 a n-1). */
function indexFor(progress: number, n: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor(progress + 0.0001)));
}

/**
 * Estilo de um item conforme o progresso da rolagem (palcos, fracionário).
 * d = progresso - índice: d >= 0 o item sai (sobe e perde opacidade);
 * d < 0 o item entra por baixo e se acomoda no centro.
 */
function itemStyle(i: number, progress: number, current: boolean, reduced: boolean): CSSProperties {
  if (reduced) {
    return { opacity: current ? 1 : 0, transform: 'none', zIndex: current ? 2 : 1 };
  }
  const d = progress - i;
  if (d >= 0) {
    const out = Math.min(1, d);
    return { opacity: 1 - out, transform: `translateY(${-8 * out}vh)`, zIndex: current ? 2 : 1 };
  }
  const enter = Math.max(0, 1 + d);
  return { opacity: enter, transform: `translateY(${8 * (1 - enter)}vh)`, zIndex: current ? 2 : 1 };
}

export function HeroSequence({ items }: { items: HeroItem[] }) {
  const n = Math.max(1, items.length);
  const sectionRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);
  const index = indexFor(progress, n);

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
      const scrolled = HEADER_PX - el.getBoundingClientRect().top;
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

  return (
    <section
      ref={sectionRef}
      className={styles.hero}
      style={{ height: `calc((100vh - ${HEADER_PX}px) * ${n + 1})` }}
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
          const current = i === index;
          return (
            <div
              key={item.id}
              className={styles.heroItem}
              style={itemStyle(i, progress, current, reduced)}
              aria-hidden={current ? undefined : true}
              inert={!current}
            >
              <div className={styles.heroArt} style={fotoStyle(item.objectPosition)}>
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
