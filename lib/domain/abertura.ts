// Abertura da página inicial: recorte de cada peça. Funções puras, sem DOM.
import type { HeroMoment, Product, RecorteDaAbertura, StoreState } from '@/lib/data/types';
import { fotoRecorte } from './fotos';

/** Altura em relação à do blazer para as peças pequenas (prompt, seção 06: escala pela forma e pelo peso visual). */
const ESCALA_POR_CATEGORIA: Record<string, number> = { relogio: 0.86, perfume: 0.62, bolsa: 0.72, acessorio: 0.62, cinto: 0.62 };

/**
 * Recorte transparente que a peça usa na abertura: o preparado para ela, quando existe, ou o do cadastro.
 * Sem recorte, undefined: foto com fundo cobriria o letreiro BOSSA.
 */
export function recorteDaPeca(state: Pick<StoreState, 'hero'>, p: Product): RecorteDaAbertura | undefined {
  const comRecorte = (h: Partial<HeroMoment>) => h.productId === p.id && !!h.src;
  const proprio = state.hero.find(comRecorte);
  if (proprio?.src) return { src: proprio.src, escala: proprio.escala, fundeBase: proprio.fundeBase };
  const src = fotoRecorte(p.images)?.src;
  return src ? { src, escala: ESCALA_POR_CATEGORIA[p.category] } : undefined;
}
