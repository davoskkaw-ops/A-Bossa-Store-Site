// Recortes e fotos de demonstração. Não são material comercial.
import type { ArtKind } from '@/lib/data/types';

export const DEMO_MEDIA_NOTICE =
  'Imagens de demonstração para desenvolvimento. Não são fotos comerciais da Bossa.';

export const ART_PNG: Record<ArtKind, string> = {
  camisa: '/media/demo/camisa-marfim.png',
  camiseta: '/media/demo/camiseta-linho.png',
  blazer: '/media/demo/blazer-linho.png',
  calca: '/media/demo/calca-cafe.png',
  vestido: '/media/demo/vestido-cafe.png',
  bolsa: '/media/demo/bolsa-caramelo.png',
  relogio: '/media/demo/relogio-aco.png',
  perfume: '/media/demo/perfume-cafe.png',
  acessorio: '/media/demo/colar-ouro.png',
  cinto: '/media/demo/cinto-cafe.png',
};

export function pngForArt(art: ArtKind, color?: string): string {
  if (art === 'camisa' && color === 'Café') return '/media/demo/camisa-cafe.png';
  if (art === 'bolsa' && color === 'Café') return '/media/demo/bolsa-cafe.png';
  if (art === 'relogio' && color === 'Café') return '/media/demo/relogio-couro.png';
  if (art === 'perfume' && color === 'Marfim') return '/media/demo/perfume-marfim.png';
  return ART_PNG[art] ?? ART_PNG.acessorio;
}

export const LOOK_PNG: Record<string, string> = {
  'look-linho': '/media/demo/look-linho.png',
  'look-alfaiataria': '/media/demo/look-alfaiataria.png',
};

export const HOME_PNG = {
  moda: '/media/demo/moda-editorial.png',
  sobre: '/media/demo/sobre-editorial.png',
  relogio: '/media/demo/relogio-aco.png',
  perfume: '/media/demo/perfume-cafe.png',
  acessorio: '/media/demo/colar-ouro.png',
} as const;
