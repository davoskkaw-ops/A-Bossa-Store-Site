import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import {
  arquivarProduto,
  avisosLook,
  duplicarProduto,
  excluirRascunho,
  lerTaxas,
  linhasFinanceiro,
  publicarLook,
  publicarVitrine,
  restaurarVersaoLook,
  restaurarVersaoProduto,
  resumoPeriodo,
  salvarConfig,
  salvarCupom,
  salvarLook,
  salvarProduto,
  salvarVitrine,
  simularCupom,
  type ProdutoInput,
} from '@/lib/services/admin-catalog';
import { contagensParaResolver } from '@/lib/services/admin-catalog';
import { filaExpedicao } from '@/lib/services/fulfillment';
import { suggestPrice } from '@/lib/domain/finance';

// O seed compartilha arrays de módulo (produtos, looks, vitrine). Cada teste parte de uma cópia.
const estadoLimpo = (): StoreState => structuredClone(createSeedState());

const ATOR = 'Gestão demonstração';
const AGORA = new Date('2026-12-23T12:00:00.000Z');

function entrada(over: Partial<ProdutoInput> = {}): ProdutoInput {
  return {
    name: 'Cinto de teste',
    brand: 'Bossa',
    description: 'Cinto de couro com fivela.',
    details: 'Couro\nFivela metálica',
    care: 'Limpar com pano seco.',
    category: 'cinto',
    department: 'complementos',
    unisex: true,
    isNew: false,
    tags: 'couro, cinto',
    optionKeys: ['size', 'color'],
    priceText: '189,00',
    costText: '72,00',
    status: 'publicado',
    variants: [{ sku: 'CIN-TST-90', color: 'Café', size: '90', volume: '', stock: 4 }],
    images: [{ alt: 'Cinto de couro café', art: 'cinto', kind: 'frente', placeholder: false, src: '/fotos/bolsa-de-couro/frente' }],
    ...over,
  };
}

describe('produtos: validação e preço em reais', () => {
  it('produto publicado precisa de fotografia; rascunho pode ficar sem foto', () => {
    const semFoto = [{ alt: 'Cinto de couro café', art: 'cinto' as const, kind: 'frente' as const, placeholder: true }];
    const publicado = salvarProduto(estadoLimpo(), entrada({ images: semFoto }), ATOR, AGORA);
    expect(publicado.ok).toBe(false);
    if (!publicado.ok) expect(publicado.erros?.images).toBe('Produto publicado precisa de pelo menos uma fotografia.');
    const rascunho = salvarProduto(estadoLimpo(), entrada({ images: semFoto, status: 'rascunho' }), ATOR, AGORA);
    expect(rascunho.ok).toBe(true);
  });

  it('converte o preço em reais para centavos e cria o produto', () => {
    const state = estadoLimpo();
    const r = salvarProduto(state, entrada(), ATOR, AGORA);
    expect(r.ok).toBe(true);
    const p = state.products.find((x) => x.name === 'Cinto de teste')!;
    expect(p.priceCents).toBe(18900);
    expect(p.costCents).toBe(7200);
    expect(p.variants[0].sku).toBe('CIN-TST-90');
  });

  it('marca o campo com erro: preço inválido, SKU repetido e publicado sem imagem', () => {
    const state = estadoLimpo();
    const semPreco = salvarProduto(state, entrada({ priceText: 'dez' }), ATOR, AGORA);
    expect(semPreco.ok).toBe(false);
    if (!semPreco.ok) expect(semPreco.erros?.priceText).toBeTruthy();

    const skuRepetido = salvarProduto(state, entrada({ variants: [{ sku: 'CAM-LIN-MAR-M', color: '', size: 'M', volume: '', stock: 1 }] }), ATOR, AGORA);
    expect(skuRepetido.ok).toBe(false);
    if (!skuRepetido.ok) expect(skuRepetido.erros?.['variants.0.sku']).toBeTruthy();

    const semImagem = salvarProduto(state, entrada({ images: [] }), ATOR, AGORA);
    expect(semImagem.ok).toBe(false);
  });

  it('exige motivo quando o estoque físico muda na edição e grava a mudança no audit', () => {
    const state = estadoLimpo();
    const criado = salvarProduto(state, entrada(), ATOR, AGORA);
    if (!criado.ok) throw new Error('deveria criar');
    const id = criado.id!;
    const mudado = entrada({ id, variants: [{ sku: 'CIN-TST-90', color: 'Café', size: '90', volume: '', stock: 6, estoqueMostrado: 4 }] });
    const semMotivo = salvarProduto(state, mudado, ATOR, AGORA);
    expect(semMotivo.ok).toBe(false);
    if (!semMotivo.ok) expect(semMotivo.erros?.motivoEstoque).toBeTruthy();
    const comMotivo = salvarProduto(state, { ...mudado, motivoEstoque: 'Entrada da nota 123' }, ATOR, AGORA);
    expect(comMotivo.ok).toBe(true);
    expect(state.audit.some((e) => e.area === 'estoque' && e.text.includes('CIN-TST-90') && e.text.includes('4 → 6'))).toBe(true);
  });

  it('restaura a versão anterior pelo histórico e mantém o estoque atual', () => {
    const state = estadoLimpo();
    const criado = salvarProduto(state, entrada(), ATOR, AGORA);
    if (!criado.ok) throw new Error('deveria criar');
    const id = criado.id!;
    salvarProduto(state, entrada({ id, name: 'Cinto renomeado', variants: [{ sku: 'CIN-TST-90', color: 'Preto', size: '90', volume: '', stock: 4, estoqueMostrado: 4 }] }), ATOR, AGORA);
    expect(state.products.find((p) => p.id === id)!.name).toBe('Cinto renomeado');
    const r = restaurarVersaoProduto(state, id, ATOR, AGORA);
    expect(r.ok).toBe(true);
    const p = state.products.find((x) => x.id === id)!;
    expect(p.name).toBe('Cinto de teste');
    expect(p.variants[0].color).toBe('Café');
    expect(p.variants[0].stock).toBe(4);
    expect(state.audit.at(-1)?.text).toContain('versão anterior restaurada');
  });

  it('não remove variação que ainda tem estoque', () => {
    const state = estadoLimpo();
    const criado = salvarProduto(state, entrada({ variants: [
      { sku: 'CIN-TST-90', color: 'Café', size: '90', volume: '', stock: 4 },
      { sku: 'CIN-TST-100', color: 'Café', size: '100', volume: '', stock: 2 },
    ] }), ATOR, AGORA);
    if (!criado.ok) throw new Error('deveria criar');
    const r = salvarProduto(state, entrada({ id: criado.id, variants: [{ sku: 'CIN-TST-90', color: 'Café', size: '90', volume: '', stock: 4 }] }), ATOR, AGORA);
    expect(r.ok).toBe(false);
  });

  it('duplica como rascunho com SKUs novos e estoque zerado', () => {
    const state = estadoLimpo();
    const r = duplicarProduto(state, 'p-camisa-linho', ATOR, AGORA);
    expect(r.ok).toBe(true);
    const copia = state.products.find((p) => p.id === (r.ok ? r.id : ''))!;
    expect(copia.status).toBe('rascunho');
    expect(copia.variants.every((v) => v.sku.endsWith('-COPIA') || v.sku.includes('-COPIA-'))).toBe(true);
    expect(copia.variants.every((v) => v.stock === 0 && v.reserved === 0)).toBe(true);
    expect(state.products.find((p) => p.id === 'p-camisa-linho')!.variants[0].stock).toBeGreaterThan(0);
  });

  it('arquiva sem apagar e não apaga produto publicado', () => {
    const state = estadoLimpo();
    expect(excluirRascunho(state, 'p-camisa-linho', ATOR, AGORA).ok).toBe(false);
    expect(arquivarProduto(state, 'p-camisa-linho', ATOR, AGORA).ok).toBe(true);
    expect(state.products.some((p) => p.id === 'p-camisa-linho')).toBe(true);
    expect(state.orders.some((o) => o.items.some((i) => i.productId === 'p-camisa-linho'))).toBe(true);
  });
});

describe('financeiro: custo ausente e denominador inválido', () => {
  it('sem custo, marca incompleto e não inventa lucro', () => {
    const state = estadoLimpo();
    const p = state.products.find((x) => x.id === 'p-camisa-linho')!;
    p.costCents = undefined;
    const linha = linhasFinanceiro([p], 0, 30)[0];
    expect(linha.completo).toBe(false);
    expect(linha.lucroCents).toBeNull();
    expect(linha.sugestao.status).toBe('incompleto');
  });

  it('bloqueia taxas e margem que somam 100% ou mais', () => {
    expect(lerTaxas('40', '60').ok).toBe(false);
    expect(lerTaxas('10', '30').ok).toBe(true);
    expect(lerTaxas('abc', '30').ok).toBe(false);
  });

  it('sugere preço a partir do custo e bloqueia denominador inválido', () => {
    expect(suggestPrice({ costCents: 7200, feesPercent: 10, marginPercent: 30 }).status).toBe('ok');
    expect(suggestPrice({ costCents: 7200, feesPercent: 60, marginPercent: 40 }).status).toBe('invalido');
  });

  it('lucro do período desconta descontos e marca dado incompleto quando falta custo', () => {
    const state = estadoLimpo();
    const comCusto = resumoPeriodo(state, AGORA, 7, 0);
    expect(comCusto.pagos).toBeGreaterThan(0);
    expect(comCusto.produtosSemCusto).not.toContain('Camisa de linho');
    state.products.find((p) => p.id === 'p-camisa-linho')!.costCents = undefined;
    const incompleto = resumoPeriodo(state, AGORA, 7, 0);
    expect(incompleto.lucroIncompleto).toBe(true);
    expect(incompleto.produtosSemCusto).toContain('Camisa de linho');
  });
});

describe('vitrine e looks', () => {
  it('a vitrine exige os quatro momentos na ordem 1 a 4, sem repetir', () => {
    const state = estadoLimpo();
    const itens = state.hero.map((h, i) => ({ id: h.id, productId: h.productId, ordem: i + 1, alt: h.alt }));
    const repetida = itens.map((i) => ({ ...i, ordem: 1 }));
    expect(salvarVitrine(state, repetida, ATOR, AGORA).ok).toBe(false);
    const invertida = itens.map((i, idx) => ({ ...i, ordem: 4 - idx }));
    expect(publicarVitrine(state, invertida, ATOR, AGORA).ok).toBe(true);
    expect(state.hero[0].id).toBe(itens[3].id);
  });

  it('não publica momento com produto despublicado', () => {
    const state = estadoLimpo();
    state.products.find((p) => p.id === 'p-relogio-aco')!.status = 'arquivado';
    const itens = state.hero.map((h, i) => ({ id: h.id, productId: h.productId, ordem: i + 1, alt: h.alt }));
    expect(publicarVitrine(state, itens, ATOR, AGORA).ok).toBe(false);
  });

  it('sinaliza vínculo inativo e número repetido, e impede publicar com aviso', () => {
    const state = estadoLimpo();
    state.products.find((p) => p.id === 'p-bolsa-couro')!.status = 'arquivado';
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const avisos = avisosLook(look.hotspots, state.products);
    expect(avisos.some((a) => a.includes('vínculo inativo'))).toBe(true);

    const entradaLook = {
      id: look.id,
      title: 'Linho ao sol',
      alt: 'Modelo de linho',
      versaoMovelConferida: true,
      hotspots: [
        { n: 1, productId: 'p-camisa-linho', x: 0.4, y: 0.3 },
        { n: 1, productId: 'p-calca-alfaiataria', x: 0.5, y: 0.6 },
      ],
    };
    const publicado = publicarLook(state, entradaLook, ATOR, AGORA);
    expect(publicado.ok).toBe(false);
    const rascunho = salvarLook(state, entradaLook, ATOR, AGORA);
    expect(rascunho.ok).toBe(true);
    expect(avisosLook([{ n: 1, productId: 'p-camisa-linho', x: 0.4, y: 0.3 }, { n: 1, productId: 'p-camisa-linho', x: 0.4, y: 0.3 }], state.products).length).toBeGreaterThan(0);
  });

  it('move um marcador e restaura a versão anterior do look', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const xAntes = look.hotspots[0].x;
    publicarLook(state, {
      id: look.id,
      title: look.title,
      alt: look.alt,
      versaoMovelConferida: true,
      hotspots: look.hotspots.map((h, i) => (i === 0 ? { n: h.n, productId: h.productId, x: 0.2, y: 0.2 } : h)),
    }, ATOR, AGORA);
    const atual = () => state.looks.find((l) => l.id === look.id)!;
    expect(atual().hotspots[0].x).toBe(0.2);
    expect(restaurarVersaoLook(state, look.id, ATOR, AGORA).ok).toBe(true);
    expect(atual().hotspots[0].x).toBe(xAntes);
  });

  it('posição fora da imagem é recusada', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const r = salvarLook(state, { id: look.id, title: 'x', alt: 'x', hotspots: [{ n: 1, productId: 'p-camisa-linho', x: 1.4, y: 0.2 }] }, ATOR, AGORA);
    expect(r.ok).toBe(false);
  });
});

describe('promoções e configurações', () => {
  it('não há cupom criado por padrão', () => {
    expect(estadoLimpo().coupons).toEqual([]);
  });

  it('cria cupom percentual, simula o total com o cálculo do checkout e recusa cupom ativo vencido', () => {
    const state = estadoLimpo();
    const ok = salvarCupom(state, { code: 'bossa10', tipo: 'percentual', valor: '10', minimo: '', validade: '2027-12-31', ativo: true }, ATOR, AGORA);
    expect(ok.ok).toBe(true);
    const cupom = state.coupons.find((c) => c.code === 'BOSSA10')!;
    expect(cupom.percent).toBe(10);
    const total = simularCupom(state, cupom, 18900, false, 1200, AGORA);
    expect(total.couponDiscountCents).toBe(1890);
    expect(total.totalCents).toBe(18900 - 1890 + 1200);
    const vencido = salvarCupom(state, { code: 'ANTIGO', tipo: 'valor', valor: '30,00', minimo: '200,00', validade: '2026-01-01', ativo: true }, ATOR, AGORA);
    expect(vencido.ok).toBe(false);
    const semValor = salvarCupom(state, { code: 'ZERO', tipo: 'percentual', valor: '0', minimo: '', validade: '2027-01-01', ativo: false }, ATOR, AGORA);
    expect(semValor.ok).toBe(false);
  });

  it('recusa faixa de CEP invertida e percentual Pix fora de 0 a 100', () => {
    const state = estadoLimpo();
    const base = { pixDescontoPercent: '5', acumula: false, estoqueBaixo: '3', entregaLocal: '12,00', cepDe: '50000000', cepAte: '53999999', freteGratisDe: '' };
    expect(salvarConfig(state, base, ATOR, AGORA).ok).toBe(true);
    expect(salvarConfig(state, { ...base, cepDe: '53000000', cepAte: '50000000' }, ATOR, AGORA).ok).toBe(false);
    expect(salvarConfig(state, { ...base, pixDescontoPercent: '150' }, ATOR, AGORA).ok).toBe(false);
  });
});

describe('indicadores: números que coincidem com a fila', () => {
  it('o indicador "para resolver" é o tamanho da fila de expedição', () => {
    const state: StoreState = estadoLimpo();
    expect(contagensParaResolver(state).paraEnviar).toBe(filaExpedicao(state.orders).length);
  });
});
