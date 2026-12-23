import { describe, expect, it } from 'vitest';
import { filterCatalog, suggestedCorrection } from '@/lib/domain/catalog';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { suggestPrice } from '@/lib/domain/finance';
import { replyAdminBento } from '@/lib/domain/bento-admin';

describe('busca do briefing', () => {
  it('camiza encontra camisa e sugere a correção sem trocar a consulta', () => {
    const found = filterCatalog(SEED_PRODUCTS, { query: 'camiza' });
    expect(found.some((p) => p.category === 'camisa')).toBe(true);
    expect(suggestedCorrection(SEED_PRODUCTS, 'camiza')).toBe('camisa');
  });

  it('plural camisas encontra camisa', () => {
    const found = filterCatalog(SEED_PRODUCTS, { query: 'camisas' });
    expect(found.some((p) => p.category === 'camisa')).toBe(true);
  });
});

describe('precificação', () => {
  it('usa margem inicial de 30% quando nenhuma regra foi definida', () => {
    const s = suggestPrice({ costCents: 7000, feesPercent: 0 });
    expect(s).toEqual({ status: 'ok', priceCents: 10000 });
  });
  it('interrompe quando o divisor é zero ou negativo', () => {
    expect(suggestPrice({ costCents: 7000, feesPercent: 70, marginPercent: 30 }).status).toBe('invalido');
  });
});

describe('Bento interno', () => {
  it('editor de conteúdo não consulta margem nem clientes', () => {
    const margem = replyAdminBento({ message: 'qual a margem da camisa?', roles: ['estudio'], panel: 'conteudo', path: '/conteudo' });
    const clientes = replyAdminBento({ message: 'liste os clientes', roles: ['estudio'], panel: 'conteudo', path: '/conteudo' });
    expect(margem.blocked).toBe(true);
    expect(clientes.blocked).toBe(true);
  });
  it('simulação de desconto não é execução', () => {
    const r = replyAdminBento({ message: 'Simula 5% de desconto no Pix nessa coleção.', roles: ['gestao'], panel: 'loja', path: '/admin' });
    expect(r.kind).toBe('rascunho');
    expect(r.needsConfirm).toBe(false);
  });
});
