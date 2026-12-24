// Abertura da página inicial: recorte de cada peça e o que falta para publicar. Funções puras, sem DOM.
import type { HeroMoment, Product, ProductStatus, RecorteDaAbertura, StoreState } from '@/lib/data/types';
import { fotoRecorte } from './fotos';

/** A abertura apresenta sempre quatro destaques (prompt, seções 06 e 15). */
export const DESTAQUES_DA_ABERTURA = 4;

/** Altura em relação à do blazer para as peças pequenas (prompt, seção 06: escala pela forma e pelo peso visual). */
const ESCALA_POR_CATEGORIA: Record<string, number> = { relogio: 0.86, perfume: 0.62, bolsa: 0.72, acessorio: 0.62, cinto: 0.62 };

/**
 * Recorte transparente que a peça usa na abertura: o preparado para ela, quando existe, ou o do cadastro.
 * Sem recorte, undefined: foto com fundo cobriria o letreiro BOSSA.
 */
export function recorteDaPeca(state: Pick<StoreState, 'hero' | 'heroDraft' | 'heroCutouts'>, p: Product): RecorteDaAbertura | undefined {
  const comRecorte = (h: HeroMoment) => h.productId === p.id && !!h.src;
  const proprio = state.hero.find(comRecorte) ?? state.heroDraft?.find(comRecorte) ?? state.heroCutouts?.[p.id];
  if (proprio?.src) return { src: proprio.src, escala: proprio.escala, fundeBase: proprio.fundeBase };
  const src = fotoRecorte(p.images)?.src;
  return src ? { src, escala: ESCALA_POR_CATEGORIA[p.category] } : undefined;
}

export interface PecaDaAbertura {
  id: string;
  name: string;
  status: ProductStatus;
  recorte?: RecorteDaAbertura;
}

/** O que impede a publicação da abertura, em frases para a tela. Vazio = pode publicar. */
export function pendenciasDaAbertura(momentos: Pick<HeroMoment, 'productId'>[], pecas: PecaDaAbertura[]): string[] {
  const faltas: string[] = [];
  if (momentos.length !== DESTAQUES_DA_ABERTURA) {
    faltas.push(`A abertura tem ${DESTAQUES_DA_ABERTURA} destaques, e aqui há ${momentos.length}.`);
  }
  momentos.forEach((m, i) => {
    const peca = pecas.find((p) => p.id === m.productId);
    const onde = `Destaque ${i + 1}:`;
    if (!peca) return faltas.push(`${onde} a peça foi removida do catálogo. Escolha outra.`);
    if (momentos.findIndex((x) => x.productId === m.productId) < i) faltas.push(`${onde} ${peca.name} já está em outro destaque. Escolha outra peça.`);
    if (peca.status !== 'publicado') faltas.push(`${onde} ${peca.name} não está publicada na loja. Publique a peça ou escolha outra.`);
    if (!peca.recorte) faltas.push(`${onde} ${peca.name} não tem foto recortada, sem fundo. Escolha outra peça.`);
  });
  return faltas;
}
