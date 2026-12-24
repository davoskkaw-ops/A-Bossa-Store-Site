import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { textoDaPeca } from '@/lib/domain/abertura';
import { descartarRascunhoVitrine, publicarVitrine, restaurarVersaoVitrine, salvarVitrine } from '@/lib/services/admin-catalog';

const ATOR = 'Gestão demonstração';
const em = (min: number) => new Date(Date.UTC(2026, 11, 24, 12, min));
const estado = (): StoreState => structuredClone(createSeedState());
const texto = (s: StoreState, id: string) => textoDaPeca(s, s.products.find((p) => p.id === id)!);
const itens = (s: StoreState, mudar: Record<number, { productId?: string; alt?: string }> = {}) =>
  s.hero.map((h, i) => ({ id: h.id, productId: h.productId, ordem: i + 1, alt: h.alt, ...mudar[i] }));

describe('texto alternativo da peça na abertura', () => {
  it('peça nova na abertura: nome e cor; sem cor, só o nome', () => {
    const s = estado();
    expect(texto(s, 'p-vestido-midi')).toBe('Vestido midi, café');
    expect(texto(s, 'p-perfume-marfim')).toBe('Perfume marfim floral');
  });

  it('a cor é a da foto recortada, quando ela diz', () => {
    const s = estado();
    const p = s.products.find((x) => x.id === 'p-vestido-midi')!;
    p.images.push({ id: 'recorte-1', kind: 'frente', alt: 'x', art: 'vestido', placeholder: false, src: 'data:image/webp;base64,AAAA', recorte: true, paraAbertura: true, width: 6, height: 12, color: 'Verde' });
    expect(texto(s, p.id)).toBe('Vestido midi, verde');
  });

  it('peça que saiu volta com o texto que estava na loja, também depois de outras publicações', () => {
    const s = estado();
    publicarVitrine(s, itens(s, { 1: { productId: 'p-camisa-linho', alt: 'Camisa de linho aberta' } }), ATOR, em(1));
    publicarVitrine(s, itens(s, { 1: { productId: 'p-perfume-marfim', alt: 'Perfume' } }), ATOR, em(2));
    expect(texto(s, 'p-relogio-aco')).toBe('Relógio de aço dourado');
    expect(texto(s, 'p-camisa-linho')).toBe('Camisa de linho aberta');
    restaurarVersaoVitrine(s, ATOR, em(3));
    expect(texto(s, 'p-perfume-marfim')).toBe('Perfume');
  });

  it('o texto salvo só no rascunho também fica, e descartar devolve o da loja', () => {
    const s = estado();
    salvarVitrine(s, itens(s, { 1: { alt: 'Relógio, outro texto' }, 2: { productId: 'p-camisa-linho', alt: 'Camisa no rascunho' } }), ATOR, em(1));
    salvarVitrine(s, itens(s), ATOR, em(2));
    expect(texto(s, 'p-camisa-linho')).toBe('Camisa no rascunho');
    salvarVitrine(s, itens(s, { 1: { alt: 'Relógio, outro texto' } }), ATOR, em(3));
    descartarRascunhoVitrine(s, ATOR, em(4));
    expect(texto(s, 'p-relogio-aco')).toBe('Relógio de aço dourado');
  });
});
