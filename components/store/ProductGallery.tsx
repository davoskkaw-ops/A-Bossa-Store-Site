'use client';

import { useRef, useState } from 'react';
import { ProductArt } from '@/components/ui/ProductArt';
import type { ImageView } from './product-options';
import styles from './store.module.css';

// Galeria em faixa com rolagem por toque (arrastar no celular). Zoom simples por botão.
export function ProductGallery({ name, images }: { name: string; images: ImageView[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);
  const total = images.length;

  function onScroll() {
    const el = track.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    setActive(Math.min(Math.max(i, 0), total - 1));
  }

  function goTo(i: number) {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    setActive(i);
  }

  return (
    <div className={styles.gallery}>
      <div className={styles.galleryTools}>
        <button type="button" className="btn btn--small" aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
          {zoom ? 'Reduzir foto' : 'Ampliar foto'}
        </button>
      </div>

      <ul ref={track} className={styles.track} onScroll={onScroll} aria-label={`Fotos de ${name}`}>
        {images.map((img) => (
          <li key={img.id} className={styles.slide}>
            <div className={`${styles.zoomBox} ${zoom ? styles.zoomOn : ''}`}>
              <ProductArt art={img.art} alt={`${name}: ${img.alt}`} />
            </div>
          </li>
        ))}
      </ul>

      {total > 1 ? (
        <div className={styles.thumbs}>
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              className={styles.thumb}
              aria-label={`Ver foto ${i + 1} de ${total}`}
              aria-current={active === i ? 'true' : undefined}
              onClick={() => goTo(i)}
            >
              <ProductArt art={img.art} />
            </button>
          ))}
        </div>
      ) : null}

      {images.some((i) => i.placeholder) ? (
        <p className="hint">Ilustração provisória. A foto real será enviada pelo painel.</p>
      ) : null}
    </div>
  );
}
