// Bento sobre peças: estoque da variação perguntada e só as peças que a pergunta cita.
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import { responderSobrePecas } from '@/lib/domain/bento-produto';

const products = createSeedState().products;
const r = (q: string) => {
  const resposta = responderSobrePecas(products, q);
  return resposta && { text: resposta.text.replace(/\u00a0/g, ' '), pecas: resposta.actions.map((a) => a.label) };
};

describe('Bento: estoque da variação perguntada', () => {
  it('tamanho esgotado na cor perguntada não vira "com estoque", e mostra o que há', () => {
    expect(r('Tem a camisa no tamanho GG em marfim?')).toEqual({
      text: 'Camisa de linho, R$ 189,00: Marfim, tamanho GG, sem estoque no momento. Há em Marfim (PP, P, M e G).',
      pecas: ['Camisa de linho'],
    });
    expect(r('Tem perfume marfim de 100ml?')!.text).toBe('Perfume marfim floral, R$ 399,00: 100 ml, sem estoque no momento. Há em 50 ml.');
  });

  it('tamanho com estoque diz em que cor', () => {
    expect(r('tem a camisa M em marfim?')!.text).toBe('Camisa de linho, R$ 189,00: com estoque em Marfim (M).');
    expect(r('camisa de linho tamanho pp')!.text).toBe('Camisa de linho, R$ 189,00: com estoque em Marfim (PP).');
  });

  it('cor ou tamanho que a peça não tem é dito como inexistente', () => {
    expect(r('Tem camisa azul?')!.text).toContain('não há azul. Há em Marfim');
    expect(r('Tem o blazer no tamanho XXL?')).toEqual({ text: 'Blazer de linho, R$ 489,00: não há tamanho XXL. Há em Linho (P, M e G).', pecas: ['Blazer de linho'] });
  });

  it('sem cor nem tamanho, uma peça só traz as variações com estoque', () => {
    expect(r('Quais tamanhos da calça estão disponíveis?')!.text).toBe('Calça de alfaiataria, R$ 229,00: com estoque em Café (PP, P, M e G).');
    expect(r('Quanto custa o relógio de aço?')!.pecas).toEqual(['Relógio de aço']);
  });

  it('peça sem nenhuma unidade é dita sem estoque', () => {
    const zerada = products.map((p) => (p.id === 'p-bolsa-couro' ? { ...p, variants: p.variants.map((v) => ({ ...v, stock: v.reserved })) } : p));
    expect(responderSobrePecas(zerada, 'preço da bolsa')!.text.replace(/\u00a0/g, ' ')).toBe('Bolsa de couro, R$ 249,00: sem estoque no momento.');
  });
});

describe('Bento: só as peças citadas', () => {
  it.each([
    ['Qual o preço da bolsa?', ['Bolsa de couro']],
    ['Tem a camisa no tamanho M em marfim?', ['Camisa de linho']],
    ['Tem camisa de seda?', ['Camisa de linho']],
    ['Tem perfume de 50 ml em estoque?', ['Perfume café amadeirado', 'Perfume marfim floral']],
    ['A camisa de linho e a bolsa têm estoque?', ['Camisa de linho', 'Bolsa de couro']],
    ['Tem algo em marfim no tamanho M?', ['Camisa de linho', 'Blusa de seda']],
    ['Vestidos no P', ['Vestido midi']],
  ])('%s', (pergunta, pecas) => {
    expect(r(pergunta)!.pecas).toEqual(pecas);
  });

  it('peça que a loja não tem não vira lista de outras peças', () => {
    expect(r('Tem tênis disponível no 42?')).toEqual({ text: 'Não encontrei essa peça na loja agora. Fale com a equipe para conferir.', pecas: ['Fale conosco'] });
  });

  it('rascunho não aparece, e pergunta sem peça pede qual é', () => {
    expect(r('tem jaqueta disponível?')!.pecas).toEqual(['Fale conosco']);
    expect(r('qual o preço?')).toBeNull();
  });
});
