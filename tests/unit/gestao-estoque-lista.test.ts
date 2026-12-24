import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { paginar } from '@/lib/domain/paginacao';
import { availableOf } from '@/lib/domain/stock';
import { filtrarEstoque } from '@/lib/services/estoque';

// O seed compartilha arrays de módulo (produtos, looks, vitrine). Cada teste parte de uma cópia.
const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const variantes = (s: StoreState) => s.products.flatMap((p) => p.variants.map((v) => ({ p, v })));
const publicada = (s: StoreState) => variantes(s).find((x) => x.p.status === 'publicado' && availableOf(x.v) > s.settings.lowStockThreshold)!;

describe('paginar', () => {
  const vinteECinco = Array.from({ length: 25 }, (_, i) => i + 1);
  it('corta a lista e informa total e quantidade de páginas', () => {
    expect(paginar(vinteECinco, 3, 10)).toEqual({ itens: [21, 22, 23, 24, 25], total: 25, pagina: 3, paginas: 3 });
  });
  it('página fora do intervalo ou inválida cai na mais próxima', () => {
    expect(paginar(vinteECinco, 99, 10).pagina).toBe(3);
    for (const invalida of [0, -4, NaN, Infinity, undefined]) expect(paginar(vinteECinco, invalida, 10).pagina).toBe(1);
    expect(paginar(vinteECinco, 2.7, 10).pagina).toBe(2);
    expect(paginar([], 5, 10)).toEqual({ itens: [], total: 0, pagina: 1, paginas: 1 });
  });
});

describe('lista do estoque', () => {
  it('todas as variações aparecem uma única vez ao percorrer as páginas', () => {
    const s = estadoLimpo();
    const { paginas, total } = filtrarEstoque(s, {});
    const vistos = Array.from({ length: paginas }, (_, i) => filtrarEstoque(s, { pagina: i + 1 }).itens.map((l) => l.sku)).flat();
    expect(total).toBe(variantes(s).length);
    expect(paginas).toBeGreaterThan(1);
    expect(vistos).toEqual(variantes(s).map((x) => x.v.sku));
  });

  it('busca por nome sem acento e sem diferenciar maiúsculas', () => {
    const s = estadoLimpo();
    const r = filtrarEstoque(s, { q: '  CALCA de alfaiataria ', porPagina: 100 });
    expect(r.total).toBeGreaterThan(0);
    expect(r.itens.every((l) => l.produto === 'Calça de alfaiataria')).toBe(true);
  });

  it('busca pelo código da variação', () => {
    const r = filtrarEstoque(estadoLimpo(), { q: 'cam-lin-mar-m' });
    expect(r.itens.map((l) => l.sku)).toEqual(['CAM-LIN-MAR-M']);
  });

  it('estoque baixo usa o mínimo da variação e, sem ele, o limite geral', () => {
    const s = estadoLimpo();
    const { v } = publicada(s);
    const lista = () => filtrarEstoque(s, { filtro: 'baixo', porPagina: 1000 }).itens.map((l) => l.sku);
    expect(lista()).not.toContain(v.sku);
    v.minStock = availableOf(v);
    expect(lista()).toContain(v.sku);
  });

  it('esgotado mostra só o que está à venda e sem unidade disponível, contando o reservado', () => {
    const s = estadoLimpo();
    const { v } = publicada(s);
    const antes = filtrarEstoque(s, { filtro: 'esgotado', porPagina: 1000 });
    v.reserved = v.stock;
    const depois = filtrarEstoque(s, { filtro: 'esgotado', porPagina: 1000 });
    expect(depois.total).toBe(antes.total + 1);
    expect(depois.itens.every((l) => l.disponivel === 0 && l.status === 'publicado')).toBe(true);
    expect(depois.itens.map((l) => l.sku)).toContain(v.sku);
  });

  it('as contagens dos filtros acompanham a busca e batem com a lista filtrada', () => {
    const s = estadoLimpo();
    for (const q of ['', 'camisa', 'nada com este nome']) {
      const { contagens } = filtrarEstoque(s, { q });
      expect(filtrarEstoque(s, { q, filtro: 'todas' }).total).toBe(contagens.todas);
      expect(filtrarEstoque(s, { q, filtro: 'baixo' }).total).toBe(contagens.baixo);
      expect(filtrarEstoque(s, { q, filtro: 'esgotado' }).total).toBe(contagens.esgotado);
    }
  });
});
