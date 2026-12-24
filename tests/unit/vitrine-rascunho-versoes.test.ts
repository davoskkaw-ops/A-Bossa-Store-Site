// Rascunho, publicação, histórico e restauração da abertura e dos looks (prompt, seção 15; guia, páginas 16 e 17).
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { recorteDaPeca } from '@/lib/domain/abertura';
import { FOTOS } from '@/lib/fotos.gen';
import {
  arquivarProduto,
  restaurarVersaoLook,
  restaurarVersaoProduto,
  salvarLook,
  salvarVitrine,
  ultimaReposicao,
  type MomentoInput,
} from '@/lib/services/admin-catalog';

const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const ATOR = 'Gestão demonstração';
const em = (minuto: number) => new Date(Date.UTC(2026, 11, 23, 12, minuto));

/** Os quatro destaques como o editor envia, com as mudanças de cada posição. */
const itens = (state: StoreState, mudancas: Record<number, Partial<MomentoInput>> = {}): MomentoInput[] =>
  state.hero.map((h, i) => ({ id: h.id, productId: h.productId, ordem: i + 1, alt: h.alt, publicado: true, ...mudancas[i] }));

describe('reposição dos formulários depois de restaurar (A4-05)', () => {
  it('a marca do look muda ao restaurar e não muda ao salvar', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const entrada = { id: look.id, title: 'Peça restaurada', alt: look.alt, published: false, hotspots: look.hotspots };
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe('');
    salvarLook(state, entrada, ATOR, em(1));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe('');
    restaurarVersaoLook(state, look.id, ATOR, em(2));
    const primeira = ultimaReposicao(state, `Look ${look.id}:`);
    expect(primeira).toBe(em(2).toISOString());
    expect(ultimaReposicao(state, 'Look look-vestido:')).toBe('');
    salvarLook(state, entrada, ATOR, em(3));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe(primeira);
    restaurarVersaoLook(state, look.id, ATOR, em(4));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe(em(4).toISOString());
  });

  it('no produto, restaurar e arquivar também repõem o formulário', () => {
    const state = estadoLimpo();
    const prefixo = 'Produto p-camisa-linho:';
    arquivarProduto(state, 'p-camisa-linho', ATOR, em(1));
    expect(ultimaReposicao(state, prefixo)).toBe(em(1).toISOString());
    state.audit.push({ at: em(2).toISOString(), actor: ATOR, area: 'produtos', text: `${prefixo} editado (Camisa). ##v=${JSON.stringify(state.products[0])}` });
    expect(ultimaReposicao(state, prefixo)).toBe(em(1).toISOString());
    expect(restaurarVersaoProduto(state, 'p-camisa-linho', ATOR, em(3)).ok).toBe(true);
    expect(ultimaReposicao(state, prefixo)).toBe(em(3).toISOString());
  });
});

describe('abertura só com foto recortada (A4-07)', () => {
  it('recusa peça sem foto recortada e deixa a abertura como estava', () => {
    const state = estadoLimpo();
    const antes = structuredClone(state.hero);
    const r = salvarVitrine(state, itens(state, { 0: { productId: 'p-vestido-midi' } }), ATOR, em(1));
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.erro).toContain('Vestido midi não tem foto recortada');
    expect(state.hero).toEqual(antes);
  });

  it('usa o recorte preparado para a peça e, sem ele, o do cadastro com a altura da categoria', () => {
    const state = estadoLimpo();
    const peca = (id: string) => state.products.find((p) => p.id === id)!;
    expect(recorteDaPeca(state, peca('p-relogio-aco'))).toEqual({ src: '/fotos/relogio-aco/recorte', escala: 0.86, fundeBase: true });
    expect(recorteDaPeca(state, peca('p-perfume-marfim'))).toEqual({ src: '/fotos/perfume-marfim-floral/recorte', escala: 0.62 });
    expect(recorteDaPeca(state, peca('p-vestido-midi'))).toBeUndefined();
  });

  it('todo recorte usado na abertura tem transparência real', () => {
    const state = estadoLimpo();
    for (const p of state.products) {
      const recorte = recorteDaPeca(state, p);
      if (recorte) expect(FOTOS[recorte.src]?.alfa, recorte.src).toBe(true);
    }
  });
});

describe('restaurar um look devolve o enquadramento (A4-EXTRA1)', () => {
  it('volta o enquadramento do computador e o do celular', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const entrada = { id: look.id, title: look.title, alt: look.alt, published: false, hotspots: look.hotspots };
    salvarLook(state, {
      ...entrada,
      enquadramento: { scale: 1.5, offsetX: 0.1, offsetY: 0 },
      enquadramentoMovel: { scale: 2, offsetX: 0, offsetY: 0 },
    }, ATOR, em(1));
    restaurarVersaoLook(state, look.id, ATOR, em(2));
    const atual = () => state.looks.find((l) => l.id === look.id)!;
    expect(atual().frame).toBeUndefined();
    expect(atual().frameMobile).toBeUndefined();
    restaurarVersaoLook(state, look.id, ATOR, em(3));
    expect(atual().frame).toEqual({ scale: 1.5, offsetX: 0.1, offsetY: 0 });
    expect(atual().frameMobile).toEqual({ scale: 2, offsetX: 0, offsetY: 0 });
  });
});
