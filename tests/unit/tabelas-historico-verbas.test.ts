import { expect, it, vi } from 'vitest';
import type { AuditEntry } from '@/lib/data/types';
import { write } from '@/lib/data/repository';
import { resetState } from '@/lib/data/store';
import { verbasParaDecidir, type VerbaDecidida, type VerbaPedida } from '@/lib/services/campaigns';
import { filtrarHistorico, filtrarVerbasDecididas, filtrarVerbasPedidas } from '@/lib/services/listas-da-gestao';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T15:00:00.000Z');
const HA_DEZ_DIAS = '2026-12-14T15:00:00.000Z';

it('histórico: quem fez, o que mudou, área e período, dez por página', () => {
  const linhas: AuditEntry[] = [
    { at: AGORA.toISOString(), actor: 'Ana Braga', area: 'estoque', text: 'Estoque de Calça chino: entrada +4.' },
    { at: HA_DEZ_DIAS, actor: 'Ana Braga', area: 'config', text: 'Configurações da loja alteradas.' },
    ...Array.from({ length: 20 }, () => ({ at: HA_DEZ_DIAS, actor: 'Rui', area: 'produtos' as const, text: 'Produto Bolsa: editado.' })),
  ];
  const f = (x: object) => filtrarHistorico(linhas, { agora: AGORA, ...x });
  expect(f({})).toMatchObject({ total: 22, deTotal: 22, paginas: 3 });
  expect(f({ q: 'ana' }).total).toBe(2);
  expect(f({ q: 'calca entrada' }).total).toBe(1);
  expect(f({ q: 'ana', area: 'config' }).total).toBe(1);
  expect(f({ q: 'ana', area: 'config', dias: 7 }).total).toBe(0);
  expect(f({ dias: 30, pagina: 3 }).itens).toHaveLength(2);
});

it('verbas: campanha, peça, conta, decisão, responsável, motivo e período', () => {
  const pedida = (id: string, nome: string, conta: string, peca: string | null = null) => ({ id, nome, conta, peca }) as VerbaPedida;
  const pedidas = [pedida('a', 'Verão no linho', 'Google Ads', 'Camisa de linho'), pedida('b', 'Couro', 'Meta Ads')];
  expect(filtrarVerbasPedidas(pedidas, { q: 'camisa' }).itens.map((v) => v.id)).toEqual(['a']);
  expect(filtrarVerbasPedidas(pedidas, { q: 'verao', conta: 'Meta Ads' })).toMatchObject({ total: 0, deTotal: 2 });

  const decidida = (id: string, extra: Partial<VerbaDecidida>): VerbaDecidida => ({ id, nome: 'Campanha', conta: 'Google Ads', decisao: 'autorizada', por: 'Ana Braga', em: AGORA.toISOString(), valorCents: 1000, ...extra });
  const decididas = [decidida('a', {}), decidida('b', { decisao: 'recusada', motivo: 'Sem espaço no mês' }), decidida('c', { em: HA_DEZ_DIAS })];
  const ids = (f: object) => filtrarVerbasDecididas(decididas, { agora: AGORA, ...f }).itens.map((v) => v.id);
  expect(ids({ q: 'espaco' })).toEqual(['b']);
  expect(ids({ decisao: 'autorizada' })).toEqual(['a', 'c']);
  expect(ids({ decisao: 'autorizada', dias: 7 })).toEqual(['a']);
  expect(ids({ conta: 'Meta Ads' })).toEqual([]);
});

it('a fila de verbas entrega todas as decisões, e não só as dez mais novas', async () => {
  resetState();
  await write((s) => {
    const modelo = s.campaigns[0];
    s.campaigns = Array.from({ length: 13 }, (_, i) => ({ ...modelo, id: `camp-${i}`, budgetAuthorization: undefined, budgetRefusal: { by: 'Ana', at: new Date(AGORA.getTime() - i * 1000).toISOString(), reason: 'Teste' } }));
  });
  expect((await verbasParaDecidir({ NODE_ENV: 'test' })).decididas).toHaveLength(13);
});
