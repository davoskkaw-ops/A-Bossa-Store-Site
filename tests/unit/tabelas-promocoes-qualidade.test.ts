import { expect, it, vi } from 'vitest';
import type { AchadoQualidade } from '@/lib/domain/quality';
import { filtrarAchados, filtrarCupons } from '@/lib/services/listas-da-gestao';

vi.mock('server-only', () => ({}));

it('cupons: código, tipo de desconto e situação', () => {
  const cupons = Array.from({ length: 23 }, (_, i) => ({ code: `NATAL${i}`, percent: i % 2 ? 10 : undefined, active: i < 5 }));
  const codigos = (f: object) => filtrarCupons(cupons, f).itens.map((c) => c.code);
  expect(filtrarCupons(cupons, {})).toMatchObject({ total: 23, deTotal: 23, paginas: 2 });
  expect(codigos({ q: 'natal22' })).toEqual(['NATAL22']);
  expect(codigos({ situacao: 'ativo', tipo: 'percentual' })).toEqual(['NATAL1', 'NATAL3']);
  expect(codigos({ situacao: 'ativo', tipo: 'valor' })).toEqual(['NATAL0', 'NATAL2', 'NATAL4']);
  expect(codigos({ situacao: 'inativo', pagina: 9 })).toHaveLength(18);
  expect(filtrarCupons([], { q: 'x' })).toMatchObject({ total: 0, deTotal: 0, paginas: 1 });
});

it('qualidade: item, detalhe, área e prioridade, com a prioridade alta primeiro', () => {
  const achado = (item: string, severidade: AchadoQualidade['severidade'], area: AchadoQualidade['area'] = 'catalogo'): AchadoQualidade => ({ item, severidade, area, detalhe: 'Descrição vazia.', href: '/admin/produtos/p' });
  const achados = [achado('Calça chino', 'baixa'), achado('Look de verão', 'alta', 'vitrine'), achado('Camisa', 'media')];
  const itens = (f: object) => filtrarAchados(achados, f).itens.map((a) => a.item);
  expect(itens({})).toEqual(['Look de verão', 'Camisa', 'Calça chino']);
  expect(itens({ q: 'calca descricao' })).toEqual(['Calça chino']);
  expect(itens({ area: 'vitrine' })).toEqual(['Look de verão']);
  expect(itens({ prioridade: 'media', area: 'vitrine' })).toEqual([]);
});
