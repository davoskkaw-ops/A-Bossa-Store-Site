// Imagem de produto em PNG. Recortes de demonstração têm transparência real.
import type { ArtKind } from '@/lib/data/types';
import { pngForArt } from '@/lib/config/media';

export function ProductArt({
  art,
  alt,
  className,
  src,
  color,
  ajuste = 'caber',
}: {
  art: ArtKind;
  alt?: string;
  className?: string;
  tone?: 'linho' | 'marfim' | 'cacau';
  src?: string;
  color?: string;
  ajuste?: 'cobrir' | 'caber';
}) {
  const href = src || pngForArt(art, color);
  return (
    // PNG obrigatório. Sem troca silenciosa de formato.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={href}
      alt={alt ?? ''}
      className={className}
      width={900}
      height={1200}
      decoding="async"
      style={{
        width: '100%',
        height: '100%',
        objectFit: ajuste === 'cobrir' ? 'cover' : 'contain',
        objectPosition: 'center',
      }}
    />
  );
}
