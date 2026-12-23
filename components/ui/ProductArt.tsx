// Ilustração provisória de produto. Substitua pela foto editorial no painel (guia, página 3).
import type { ArtKind } from '@/lib/data/types';

const PATHS: Record<ArtKind, string> = {
  camisa: 'M90 60 L130 40 Q150 52 170 40 L210 60 L250 110 L226 128 L206 104 L206 360 L94 360 L94 104 L74 128 L50 110 Z',
  camiseta: 'M100 50 Q150 80 200 50 L250 90 L226 120 L206 104 L206 360 L94 360 L94 104 L74 120 L50 90 Z',
  blazer: 'M88 52 L124 42 Q150 62 176 42 L212 52 L250 150 L222 166 L210 130 L210 362 L90 362 L90 130 L78 166 L50 150 Z',
  calca: 'M96 40 L204 40 L214 370 L162 370 L150 150 L138 370 L86 370 Z',
  vestido: 'M118 40 L182 40 L192 110 Q238 190 252 366 L48 366 Q62 190 108 110 Z',
  bolsa: 'M96 150 Q96 80 150 80 Q204 80 204 150 M80 150 L220 150 L232 330 L68 330 Z',
  relogio: 'M118 60 L182 60 L178 110 L122 110 Z M122 290 L178 290 L182 340 L118 340 Z M150 110 A 80 80 0 1 1 149.9 110 Z',
  perfume: 'M128 120 L172 120 L172 150 L196 180 L196 340 L104 340 L104 180 L128 150 Z M134 90 L166 90 L166 120 L134 120 Z',
  acessorio: 'M150 90 A 60 60 0 1 1 149.9 90 Z M150 120 A 30 30 0 1 0 150.1 120 Z',
  cinto: 'M40 180 L260 180 L260 220 L40 220 Z M236 160 L276 200 L236 240 L226 230 L256 200 L226 170 Z',
};

export function ProductArt({
  art,
  alt,
  className,
  tone = 'linho',
}: {
  art: ArtKind;
  alt?: string;
  className?: string;
  tone?: 'linho' | 'marfim' | 'cacau';
}) {
  const bg = tone === 'cacau' ? '#564036' : tone === 'marfim' ? '#F8F4EB' : '#EFE7D9';
  const ink = tone === 'cacau' ? 'rgba(248,244,235,0.35)' : 'rgba(57,39,31,0.28)';
  return (
    <svg
      viewBox="0 0 300 400"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      data-placeholder="true"
      data-art={art}
    >
      <rect width="300" height="400" fill={bg} />
      <radialGradient id={`g-${art}-${tone}`} cx="50%" cy="40%" r="70%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
      </radialGradient>
      <rect width="300" height="400" fill={`url(#g-${art}-${tone})`} />
      <ellipse cx="150" cy="372" rx="92" ry="8" fill="rgba(57,39,31,0.12)" />
      <path d={PATHS[art]} fill="none" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
