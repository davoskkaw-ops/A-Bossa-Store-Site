import { describe, expect, it } from 'vitest';
import { ordemDoPainel } from '@/components/store/look-ordem';

// No painel do look, o Tab segue o que se vê: linha aberta, botão "Adicionar à sacola" e só então as outras linhas.
describe('ordem dos blocos do painel do look', () => {
  const linhas = ['1', '2', '3'];

  it('com o painel ao lado da foto, a ação vem logo depois da linha em que se apoia', () => {
    expect(ordemDoPainel(linhas, 'acao', 0)).toEqual(['1', 'acao', '2', '3']);
    expect(ordemDoPainel(linhas, 'acao', 1)).toEqual(['1', '2', 'acao', '3']);
    expect(ordemDoPainel(linhas, 'acao', 2)).toEqual(['1', '2', '3', 'acao']);
  });

  it('presa à base do painel, no servidor e antes de medir, a ação é a última', () => {
    expect(ordemDoPainel(linhas, 'acao', null)).toEqual(['1', '2', '3', 'acao']);
  });

  it('é a mesma ordem que o CSS desenha: linhas em 0, 2, 4 e a ação logo depois da sua linha', () => {
    for (const indice of [0, 1, 2]) {
      const ordemNoCss = new Map<string, number>([...linhas.map((l, k) => [l, k * 2] as const), ['acao', indice * 2 + 1]]);
      const desenhada = [...ordemNoCss.keys()].sort((a, b) => ordemNoCss.get(a)! - ordemNoCss.get(b)!);
      expect(ordemDoPainel(linhas, 'acao', indice)).toEqual(desenhada);
    }
  });

  it('look sem peças mostra só a ação, e a lista recebida não muda', () => {
    expect(ordemDoPainel([], 'acao', 0)).toEqual(['acao']);
    expect(ordemDoPainel(linhas, 'acao', 0)).toHaveLength(4);
    expect(linhas).toEqual(['1', '2', '3']);
  });
});
