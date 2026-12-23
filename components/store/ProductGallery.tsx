'use client';

// Galeria da peça: arrasto com mouse e toque, foto central maior com vizinhas desfocadas,
// zoom no ponto escolhido com arrasto da imagem, tela cheia e sincronização com a cor escolhida.
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ProductArt } from '@/components/ui/ProductArt';
import type { ImageView } from './product-options';
import styles from './store.module.css';

type FullMode = 'off' | 'native' | 'overlay';

export function ProductGallery({ name, images, color }: { name: string; images: ImageView[]; color?: string }) {
  const track = useRef<HTMLUListElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; panX: number; panY: number; moved: boolean } | null>(null);
  // Um arrasto termina com um clique; esse clique não deve ampliar a foto.
  const suppressClick = useRef(false);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [full, setFull] = useState<FullMode>('off');
  const [notice, setNotice] = useState<string | null>(null);
  const total = images.length;

  function goTo(i: number, smooth = true) {
    const el = track.current;
    const child = el?.children[i] as HTMLElement | undefined;
    if (!el || !child) return;
    el.scrollTo({ left: child.offsetLeft - (el.clientWidth - child.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
    setActive(i);
  }

  // Sincroniza com a cor: vai à primeira foto daquela cor ou, sem foto, à foto geral com aviso.
  useEffect(() => {
    const hasColorPhotos = images.some((i) => i.color);
    if (!color || !hasColorPhotos) {
      setNotice(null);
      return;
    }
    const exact = images.findIndex((i) => i.color === color);
    if (exact >= 0) {
      setNotice(null);
      goTo(exact);
      return;
    }
    const general = images.findIndex((i) => !i.color);
    setNotice(`Ainda não há foto na cor ${color}. Mostrando a foto geral.`);
    goTo(general >= 0 ? general : 0);
    // Só a troca de cor dispara a sincronização.
  }, [color]);

  // Descobre a foto centralizada após a rolagem (nativa, toque ou arrasto).
  function onScroll() {
    const el = track.current;
    if (!el || dragging) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((child, i) => {
      const c = child as HTMLElement;
      const dist = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    setActive(Math.min(Math.max(best, 0), Math.max(total - 1, 0)));
  }

  // Arrasto com mouse: rola a faixa; com a imagem ampliada, arrasta a própria foto.
  function onPointerDown(e: ReactPointerEvent<HTMLUListElement>) {
    suppressClick.current = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, left: track.current?.scrollLeft ?? 0, panX: pan.x, panY: pan.y, moved: false };
    setDragging(true);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLUListElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) d.moved = true;
    if (zoom) {
      setPan({ x: d.panX + dx, y: d.panY + dy });
    } else if (track.current) {
      track.current.scrollLeft = d.left - dx;
    }
  }

  function endDrag() {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    suppressClick.current = !!d?.moved;
    if (d && !zoom) goTo(active);
  }

  // Zoom: a ampliação parte do ponto tocado ou clicado.
  function onZoomClick(e: ReactMouseEvent<HTMLDivElement>) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / Math.max(1, box.width)) * 100;
    const y = ((e.clientY - box.top) / Math.max(1, box.height)) * 100;
    setOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
    if (!zoom) {
      setZoom(true);
      setPan({ x: 0, y: 0 });
    }
  }

  function toggleZoom() {
    setZoom((z) => !z);
    setPan({ x: 0, y: 0 });
    setOrigin('50% 50%');
  }

  // Tela cheia: API nativa quando existe; senão, sobreposição com Esc para sair.
  function enterFull() {
    const el = shell.current;
    if (!el) return;
    if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().then(
        () => setFull('native'),
        () => setFull('overlay'),
      );
    } else {
      setFull('overlay');
    }
  }

  function exitFull() {
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen();
    }
    setFull('off');
  }

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFull((m) => (m === 'native' ? 'off' : m));
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (full !== 'overlay') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull('off');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [full]);

  const isOverlay = full === 'overlay';

  return (
    <div
      ref={shell}
      className={`${styles.gallery} ${isOverlay ? styles.galleryOverlay : ''}`}
      role={isOverlay ? 'dialog' : undefined}
      aria-modal={isOverlay ? true : undefined}
      aria-label={isOverlay ? `Fotos de ${name} em tela cheia` : undefined}
    >
      <div className={styles.galleryTools}>
        <button type="button" className="btn btn--small" aria-pressed={zoom} onClick={toggleZoom}>
          {zoom ? 'Reduzir foto' : 'Ampliar foto'}
        </button>
        <button type="button" className="btn btn--small" onClick={full === 'off' ? enterFull : exitFull}>
          {full === 'off' ? 'Tela cheia' : 'Sair da tela cheia'}
        </button>
      </div>

      <ul
        ref={track}
        className={`${styles.track} ${dragging ? styles.trackDragging : ''}`}
        onScroll={onScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        aria-label={`Fotos de ${name}`}
      >
        {images.map((img, i) => (
          <li key={img.id} className={`${styles.slide} ${i === active ? '' : styles.slideSide}`}>
            <div
              className={`${styles.zoomBox} ${zoom ? styles.zoomOn : ''}`}
              style={
                zoom
                  ? { transformOrigin: origin, transform: `translate(${pan.x}px, ${pan.y}px) scale(1.8)` }
                  : undefined
              }
              onClick={zoom ? undefined : onZoomClick}
            >
              <ProductArt art={img.art} src={img.src} color={img.color} alt={`${name}: ${img.alt}`} ajuste="caber" />
            </div>
          </li>
        ))}
      </ul>

      {total > 1 ? (
        <div className={styles.visuallyHidden}>
          {images.map((img, i) => (
            <button key={img.id} type="button" onClick={() => goTo(i)} aria-current={active === i ? 'true' : undefined}>
              Ver foto {i + 1} de {total}
            </button>
          ))}
        </div>
      ) : null}

      {notice ? (
        <p className="hint" role="status">
          {notice}
        </p>
      ) : null}

      {images.some((i) => i.placeholder) ? (
        <p className="hint">Imagem de demonstração em PNG. A foto comercial será enviada pelo painel.</p>
      ) : null}
    </div>
  );
}
