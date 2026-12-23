import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import {
  aplicarLote,
  ajustarEstoque,
  estoqueVendido,
  lerLoteTexto,
  previaLote,
  produtoTemEstoqueBaixo,
} from '@/lib/services/admin-catalog';

// O seed compartilha arrays de módulo (produtos, looks, vitrine). Cada teste parte de uma cópia.
const estadoLimpo = (): StoreState => structuredClone(createSeedState());

const ATOR = 'Gestão demonstração';
const AGORA = new Date('2026-12-23T12:00:00.000Z');
const SKU_M = 'CAM-LIN-MAR-M'; // seed: 8 em estoque, 0 reservado
const SKU_G = 'CAM-LIN-MAR-G'; // seed: 5 em estoque, 0 reservado

function variante(state: StoreState, sku: string) {
  return state.products.flatMap((p) => p.variants).find((v) => v.sku === sku)!;
}

function produtoDe(state: StoreState, sku: string) {
  return state.products.find((p) => p.variants.some((v) => v.sku === sku))!;
}

describe('ajuste de estoque com motivo e responsável', () => {
  it('exige motivo e sinal coerente com o tipo', () => {
    const state = estadoLimpo();
    const base = { productId: produtoDe(state, SKU_M).id, sku: SKU_M };
    expect(ajustarEstoque(state, { ...base, tipo: 'entrada', delta: 2, motivo: '' }, ATOR, AGORA).ok).toBe(false);
    expect(ajustarEstoque(state, { ...base, tipo: 'entrada', delta: -2, motivo: 'Reposição' }, ATOR, AGORA).ok).toBe(false);
    expect(ajustarEstoque(state, { ...base, tipo: 'saida', delta: 2, motivo: 'Avaria' }, ATOR, AGORA).ok).toBe(false);
    expect(ajustarEstoque(state, { ...base, tipo: 'ajuste', delta: 0, motivo: 'Contagem' }, ATOR, AGORA).ok).toBe(false);
    expect(variante(state, SKU_M).stock).toBe(8);
  });

  it('não deixa o estoque cair abaixo do reservado nem ficar negativo', () => {
    const state = estadoLimpo();
    variante(state, SKU_M).reserved = 3;
    const base = { productId: produtoDe(state, SKU_M).id, sku: SKU_M };
    expect(ajustarEstoque(state, { ...base, tipo: 'saida', delta: -6, motivo: 'Contagem' }, ATOR, AGORA).ok).toBe(false);
    expect(ajustarEstoque(state, { ...base, tipo: 'saida', delta: -9, motivo: 'Contagem' }, ATOR, AGORA).ok).toBe(false);
    expect(variante(state, SKU_M).stock).toBe(8);
  });

  it('registra uma linha de audit com tipo, quantidade, motivo e responsável', () => {
    const state = estadoLimpo();
    const antes = state.audit.length;
    const base = { productId: produtoDe(state, SKU_M).id, sku: SKU_M };
    const r = ajustarEstoque(state, { ...base, tipo: 'devolucao', delta: 1, motivo: 'Cliente devolveu peça sem uso' }, ATOR, AGORA);
    expect(r.ok).toBe(true);
    expect(variante(state, SKU_M).stock).toBe(9);
    expect(state.audit.length).toBe(antes + 1);
    const linha = state.audit.at(-1)!;
    expect(linha.area).toBe('estoque');
    expect(linha.actor).toBe(ATOR);
    expect(linha.text).toContain('8 → 9');
    expect(linha.text).toContain('Cliente devolveu peça sem uso');
  });
});

describe('ajuste em lote: prévia e confirmação em duas etapas', () => {
  it('lê o texto SKU;quantidade e recusa linhas mal formadas ou com zero', () => {
    const lido = lerLoteTexto(`${SKU_M};+5\n${SKU_G} -2\nLINHA RUIM\nCAM-LIN-MAR-P;0`);
    expect(lido.linhas).toEqual([
      { sku: SKU_M, delta: 5 },
      { sku: SKU_G, delta: -2 },
    ]);
    expect(lido.erros).toHaveLength(2);
  });

  it('prévia mostra antes e depois e marca SKU desconhecido e repetido', () => {
    const state = estadoLimpo();
    const previa = previaLote(state, [{ sku: SKU_M, delta: 2 }, { sku: 'NAO-EXISTE', delta: 1 }, { sku: SKU_M, delta: 1 }], 'Reposição');
    expect(previa.pronto).toBe(false);
    expect(previa.linhas[0]).toMatchObject({ antes: 8, depois: 10 });
    expect(previa.linhas[1].erro).toMatch(/não encontrado/);
    expect(previa.linhas[2].erro).toMatch(/repetido/);
  });

  it('não aplica sem confirmação e não altera nada', () => {
    const state = estadoLimpo();
    const r = aplicarLote(state, [{ sku: SKU_M, delta: 2 }], 'Reposição', false, ATOR, AGORA);
    expect(r.ok).toBe(false);
    expect(variante(state, SKU_M).stock).toBe(8);
  });

  it('recusa o lote inteiro se o estoque mudou desde a prévia', () => {
    const state = estadoLimpo();
    variante(state, SKU_G).stock = 4; // alguém mexeu depois da prévia (era 5)
    const r = aplicarLote(state, [
      { sku: SKU_M, delta: 2, estoqueEsperado: 8 },
      { sku: SKU_G, delta: -1, estoqueEsperado: 5 },
    ], 'Contagem', true, ATOR, AGORA);
    expect(r.ok).toBe(false);
    expect(variante(state, SKU_M).stock).toBe(8);
    expect(variante(state, SKU_G).stock).toBe(4);
  });

  it('aplica todas as linhas ou nenhuma e grava uma linha de audit por SKU', () => {
    const state = estadoLimpo();
    const antes = state.audit.length;
    const invalido = aplicarLote(state, [
      { sku: SKU_M, delta: 2 },
      { sku: SKU_G, delta: -99 },
    ], 'Contagem', true, ATOR, AGORA);
    expect(invalido.ok).toBe(false);
    expect(variante(state, SKU_M).stock).toBe(8);

    const ok = aplicarLote(state, [
      { sku: SKU_M, delta: 2, estoqueEsperado: 8 },
      { sku: SKU_G, delta: -1, estoqueEsperado: 5 },
    ], 'Contagem de conferência', true, ATOR, AGORA);
    expect(ok.ok).toBe(true);
    expect(variante(state, SKU_M).stock).toBe(10);
    expect(variante(state, SKU_G).stock).toBe(4);
    expect(state.audit.length).toBe(antes + 2);
  });
});

describe('indicadores ligados ao estoque', () => {
  it('estoque baixo usa disponível (estoque menos reservado) e só produto publicado', () => {
    const state = estadoLimpo();
    const p = produtoDe(state, SKU_G);
    p.variants.forEach((v) => {
      v.stock = 10;
      v.reserved = 0;
    });
    expect(produtoTemEstoqueBaixo(p, 3)).toBe(false);
    variante(state, SKU_G).reserved = 8; // disponível 2, abaixo do mínimo 3
    expect(produtoTemEstoqueBaixo(p, 3)).toBe(true);
    p.status = 'rascunho';
    expect(produtoTemEstoqueBaixo(p, 3)).toBe(false);
  });

  it('vendido é calculado a partir de pedidos com baixa de estoque e pagamento aprovado', () => {
    const state = estadoLimpo();
    expect(estoqueVendido(state, SKU_M)).toBe(1);
    expect(estoqueVendido(state, SKU_G)).toBe(0);
  });
});
