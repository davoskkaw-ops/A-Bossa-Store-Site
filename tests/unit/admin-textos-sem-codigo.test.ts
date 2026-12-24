import { beforeEach, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { registrarLancamento } from '@/lib/services/financeiro';
import { historicoDaPeca, historicoRecente } from '@/lib/services/historico';
import { ajustarEstoque, auditar } from '@/lib/services/admin-catalog';

// O que a gestão lê no histórico: nomes, reais e datas por extenso, sem código interno nem centavos.
const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
beforeEach(() => resetState());

it('lançamento financeiro é gravado em reais e com a data do dia a dia', () => {
  const s = getState();
  expect(registrarLancamento(s, { kind: 'custo_variavel', label: 'Embalagem', amountText: '1.234,56', date: '2026-12-03' }, ATOR, AGORA).ok).toBe(true);
  const gravado = s.audit.at(-1)!.text.replace(/\s/g, ' ');
  expect(gravado).toBe('Lançamento financeiro: custo variável Embalagem, R$ 1.234,56 em 03/12/2026.');
  expect(historicoRecente(s, 1)[0].text.replace(/\s/g, ' ')).toBe(gravado);
});

it('histórico da peça mostra o nome dela e da opção, e só o que é dela', () => {
  const s = getState();
  auditar(s, 'produtos', ATOR, 'Produto p-camisa-linho: editado (Camisa de linho, Publicado).', AGORA, { id: 'x' });
  auditar(s, 'produtos', ATOR, 'Produto p-bolsa-couro: editado (Bolsa de couro, Publicado).', AGORA);
  ajustarEstoque(s, { productId: 'p-camisa-linho', sku: 'CAM-LIN-MAR-M', tipo: 'entrada', delta: 1, motivo: 'Nota 12' }, ATOR, AGORA);
  const textos = historicoDaPeca(s, 'p-camisa-linho').map((e) => e.text);
  expect(textos).toHaveLength(2);
  expect(textos[0]).toMatch(/^Camisa de linho, Marfim, M: entrada \+1/);
  expect(textos[1]).toBe('Produto Camisa de linho: editado (Camisa de linho, Publicado).');
});
