import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { ajustarEstoque, salvarProduto, type ProdutoInput } from '@/lib/services/admin-catalog';
import { createCheckout } from '@/lib/services/checkout';
import { applyPaymentEvent } from '@/lib/services/payments';

// Formulário da peça e estoque: só muda o que a pessoa alterou, sem desfazer o que aconteceu com a tela aberta.
const ATOR = 'Gestão demonstração';
const T0 = new Date('2026-12-23T12:00:00.000Z');
const depois = (min: number) => new Date(T0.getTime() + min * 60_000);
const M = 'CAM-LIN-MAR-M';
const P = 'CAM-LIN-MAR-P';

const peca = () => getState().products.find((p) => p.id === 'p-camisa-linho')!;
const variacao = (sku: string) => peca().variants.find((v) => v.sku === sku)!;

/** O que a tela recebe ao abrir. */
function abrirFormulario(): ProdutoInput {
  const p = peca();
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    description: p.description,
    details: p.details.join('\n'),
    care: p.care,
    category: p.category as ProdutoInput['category'],
    department: p.department,
    unisex: p.unisex,
    isNew: p.isNew,
    tags: p.tags.join(', '),
    optionKeys: p.optionKeys,
    priceText: (p.priceCents / 100).toFixed(2).replace('.', ','),
    costText: '72,00',
    status: p.status,
    variants: p.variants.map((v) => ({ sku: v.sku, color: v.color ?? '', size: v.size ?? '', volume: v.volume ?? '', stock: v.stock, estoqueMostrado: v.stock })),
    images: p.images.map((im) => ({ alt: im.alt, art: im.art, kind: im.kind, placeholder: im.placeholder, src: im.src, color: im.color ?? '' })),
    motivoEstoque: '',
  };
}

const digitar = (f: ProdutoInput, sku: string, stock: number) => {
  f.variants.find((v) => v.sku === sku)!.stock = stock;
  f.motivoEstoque = 'Contagem da prateleira';
};
const salvar = (f: ProdutoInput) => salvarProduto(getState(), f, ATOR, depois(5));
const indice = (f: ProdutoInput, sku: string) => f.variants.findIndex((v) => v.sku === sku);

async function comprar(sku: string, qty: number, pagar: boolean) {
  const key = `formulario-${sku}-${qty}-${pagar}`;
  const r = await createCheckout({
    customer: { id: 'u-test', name: 'Teste', email: 'teste@exemplo.com' },
    lines: [{ productId: 'p-camisa-linho', variantId: sku, qty }],
    address: { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'Centro', city: 'Recife', uf: 'PE' },
    method: 'pix',
    idempotencyKey: key,
    now: T0,
    env: { NODE_ENV: 'test' },
  });
  expect(r.ok).toBe(true);
  const o = getState().orders.find((x) => x.payment.idempotencyKey === key)!;
  if (pagar) await applyPaymentEvent({ eventId: `ev-${key}`, orderId: o.id, status: 'aprovado', amountCents: o.totalCents }, depois(1));
}

beforeEach(() => resetState());

describe('formulário da peça: estoque', () => {
  it('não desfaz a venda feita com a tela aberta quando a pessoa muda outro tamanho', async () => {
    const f = abrirFormulario();
    const antesM = variacao(M).stock;
    const antesP = variacao(P).stock;
    await comprar(M, 1, true);
    expect(variacao(M).stock).toBe(antesM - 1);

    digitar(f, P, antesP + 5);
    expect(salvar(f)).toMatchObject({ ok: true, estoques: { [M]: antesM - 1, [P]: antesP + 5 } });
    expect(variacao(M).stock).toBe(antesM - 1);
    expect(variacao(P).stock).toBe(antesP + 5);
    expect(getState().stockMovements.filter((m) => m.sku === M && m.tipo === 'ajuste')).toEqual([]);
  });

  it('recusa a variação que mudou no servidor, diz de quanto para quanto e não grava nada', () => {
    const f = abrirFormulario();
    const antes = variacao(M).stock;
    const nome = peca().name;
    ajustarEstoque(getState(), { productId: f.id!, sku: M, tipo: 'saida', delta: -1, motivo: 'Peça com defeito' }, ATOR, depois(1));
    digitar(f, M, antes + 2);
    f.name = 'Camisa com outro nome';

    const r = salvar(f);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erros?.[`variants.${indice(f, M)}.stock`]).toBe(
      `O estoque de Marfim, M mudou de ${antes} para ${antes - 1} enquanto esta tela estava aberta. Confira e salve de novo.`,
    );
    expect(r.erro).toMatch(/nada foi salvo/i);
    expect(r.estoques?.[M]).toBe(antes - 1);
    expect(variacao(M).stock).toBe(antes - 1);
    expect(peca().name).toBe(nome);

    // A tela mostra o valor atual; salvar de novo leva o nome e o estoque conferido.
    Object.assign(f.variants[indice(f, M)], { stock: antes + 1, estoqueMostrado: antes - 1 });
    expect(salvar(f).ok).toBe(true);
    expect(variacao(M).stock).toBe(antes + 1);
    expect(peca().name).toBe('Camisa com outro nome');
  });

  it('recusa valor abaixo do reservado e diz a quantidade reservada', async () => {
    await comprar(M, 2, false);
    const f = abrirFormulario();
    const antes = variacao(M).stock;
    digitar(f, M, 1);
    const r = salvar(f);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros?.[`variants.${indice(f, M)}.stock`]).toBe('O estoque não pode ficar abaixo do reservado (2).');
    expect(variacao(M)).toMatchObject({ stock: antes, reserved: 2 });

    digitar(f, M, 2);
    expect(salvar(f).ok).toBe(true);
    expect(variacao(M)).toMatchObject({ stock: 2, reserved: 2 });
  });

  it('variação não tocada não muda, não pede motivo e não gera movimento', () => {
    const f = abrirFormulario();
    f.priceText = '199,00';
    expect(salvar(f).ok).toBe(true);
    expect(peca().priceCents).toBe(19900);
    expect(getState().stockMovements).toEqual([]);
  });

  it('grava um movimento por variação alterada, com motivo, responsável e horário', () => {
    const f = abrirFormulario();
    const antes = variacao(M).stock;
    digitar(f, M, antes - 3);
    expect(salvar(f).ok).toBe(true);
    expect(getState().stockMovements).toEqual([
      expect.objectContaining({ sku: M, delta: -3, tipo: 'ajuste', motivo: 'Edição da peça: Contagem da prateleira', ator: ATOR, criadoEm: depois(5).toISOString() }),
    ]);
  });

  it('variação nova com estoque inicial também grava movimento', () => {
    const f = abrirFormulario();
    f.variants.push({ sku: 'CAM-LIN-MAR-XG', color: 'Marfim', size: 'XG', volume: '', stock: 4 });
    expect(salvar(f).ok).toBe(true);
    expect(variacao('CAM-LIN-MAR-XG').stock).toBe(4);
    expect(getState().stockMovements).toEqual([expect.objectContaining({ sku: 'CAM-LIN-MAR-XG', delta: 4, motivo: 'Edição da peça' })]);
  });

  it('variação removida em outra aba não volta com o estoque da tela antiga', () => {
    const f = abrirFormulario();
    const antes = variacao(P).stock;
    expect(antes).toBeGreaterThan(0);
    peca().variants = peca().variants.filter((v) => v.sku !== P);
    expect(salvar(f).ok).toBe(true);
    expect(variacao(P).stock).toBe(0);
  });
});
