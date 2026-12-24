import { describe, expect, it } from 'vitest';
import { listarClientes } from '@/components/admin/clientes';
import { createSeedState } from '@/lib/data/seed';
import { contemPalavras } from '@/lib/domain/busca';
import { filtrarEstoque } from '@/lib/services/estoque';

const buscar = (q: string) => filtrarEstoque(structuredClone(createSeedState()), { q, porPagina: 1000 }).itens;

describe('busca do Estoque por palavras', () => {
  it('acha o produto e a cor juntos, em qualquer ordem', () => {
    const linhas = buscar('camisa marfim');
    expect(linhas.length).toBeGreaterThan(0);
    expect(linhas.every((l) => l.produto === 'Camisa de linho' && l.opcoes.startsWith('Marfim'))).toBe(true);
    expect(buscar('MARFIM  camisa').map((l) => l.sku)).toEqual(linhas.map((l) => l.sku));
  });

  it('a letra sozinha é o tamanho, e não um pedaço de outra palavra', () => {
    expect(buscar('camisa marfim g').map((l) => l.sku)).toEqual(['CAM-LIN-MAR-G']);
    expect(buscar('Marfim, P').every((l) => /, P$/.test(l.opcoes))).toBe(true);
    expect(buscar('Marfim, P').map((l) => l.sku)).toContain('CAM-LIN-MAR-P');
  });

  it('exige todas as palavras', () => {
    expect(buscar('camisa xyz')).toEqual([]);
  });

  it('continua achando pelo código, inteiro ou em parte, e por parte do nome', () => {
    expect(buscar('cam-lin-mar-m').map((l) => l.sku)).toEqual(['CAM-LIN-MAR-M']);
    expect(buscar('lin-mar').length).toBeGreaterThan(1);
    expect(buscar('cam').some((l) => l.produto === 'Camisa de linho')).toBe(true);
  });
});

it('contemPalavras: busca vazia vale para todos; acento e maiúscula não importam', () => {
  expect(contemPalavras('Calça de alfaiataria', '  ')).toBe(true);
  expect(contemPalavras('Calça de alfaiataria', 'ALFAIATARIA calca')).toBe(true);
});

it('clientes: nome e sobrenome achados mesmo com palavra no meio', () => {
  const s = structuredClone(createSeedState());
  s.users.find((u) => u.id === 'u-ana')!.name = 'Ana Maria Lima';
  expect(listarClientes(s, 'ana lima').map((c) => c.id)).toEqual(['u-ana']);
});
