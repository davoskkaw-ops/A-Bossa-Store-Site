// Preço, margem, lançamentos e conciliação. Fórmula do guia (página 17): preço = (custo + despesas) / (1 - taxas - margem).
import type { FinanceEntry, Order, OrderItem, Product } from '@/lib/data/types';
import { contestacaoAberta } from './contestacao';
import { formatBRL } from './money';
import { itensQueNaoSairam } from './packing';
import { recebimentoEmAberto, valorPago } from './recebimento';
import { restanteADevolver, totalDevolvido } from './reembolso';

export interface PriceInput {
  costCents: number | undefined;
  /** Despesas unitárias (embalagem, separação etc.). Ausente = zero. */
  unitExpenseCents?: number;
  feesPercent: number;
  /** Margem-alvo da categoria. Ausente = dado incompleto. */
  marginPercent?: number;
}

export type PriceSuggestion =
  | { status: 'ok'; priceCents: number }
  | { status: 'incompleto'; message: string }
  | { status: 'invalido'; message: string };

export function suggestPrice(input: PriceInput): PriceSuggestion {
  if (input.costCents === undefined || input.costCents === null) {
    return { status: 'incompleto', message: 'Falta o custo unitário. Preencha para sugerir o preço.' };
  }
  if (input.marginPercent === undefined || input.marginPercent === null) {
    return { status: 'incompleto', message: 'Falta a margem-alvo da categoria. Defina em Configurações.' };
  }
  const denominator = 1 - (input.feesPercent + input.marginPercent) / 100;
  if (denominator <= 0) {
    return { status: 'invalido', message: 'Taxas somadas à margem chegam a 100% ou mais. Ajuste os percentuais.' };
  }
  const base = input.costCents + (input.unitExpenseCents ?? 0);
  return { status: 'ok', priceCents: Math.ceil(base / denominator) };
}

export interface ProfitInput {
  priceCents: number;
  costCents: number | undefined;
  feesPercent: number;
  unitExpenseCents?: number;
}

/** Taxas configuradas sobre um preço ou total, em centavos. */
export function taxasSobrePreco(priceCents: number, feesPercent: number): number {
  return Math.round((priceCents * feesPercent) / 100);
}

/** Lucro estimado por unidade: preço - custo - despesas unitárias - taxas. Sem custo, o resultado é null. */
export function estimatedProfitCents(input: ProfitInput): number | null {
  if (input.costCents === undefined || input.costCents === null) return null;
  const fees = taxasSobrePreco(input.priceCents, input.feesPercent);
  return input.priceCents - input.costCents - (input.unitExpenseCents ?? 0) - fees;
}

/**
 * Custo e despesa de uma unidade vendida: os do dia da venda, guardados no pedido. Pedido antigo, que não guardou
 * nenhum dos dois, usa os atuais da peça.
 */
export function custosDoItem(
  item: Pick<OrderItem, 'unitCostCents' | 'unitExpenseCents'>,
  peca: Pick<Product, 'costCents' | 'unitExpenseCents'> | undefined,
): { costCents: number | undefined; unitExpenseCents: number } {
  const guardou = item.unitCostCents !== undefined || item.unitExpenseCents !== undefined;
  return {
    costCents: item.unitCostCents ?? peca?.costCents,
    unitExpenseCents: (guardou ? item.unitExpenseCents : peca?.unitExpenseCents) ?? 0,
  };
}

/**
 * Base da margem da simulação (P-43): subtotal menos descontos concedidos. Frete não entra no lucro.
 */
export function baseMargemCents(input: { subtotalCents: number; descontoCents: number }): number {
  return Math.max(0, input.subtotalCents - input.descontoCents);
}

/**
 * Margem da simulação de promoção (P-43): base - custo - taxas configuradas sobre a base.
 * `totalCents` é a base sem frete (use baseMargemCents). As taxas saem antes da margem.
 * Sem custo informado, o resultado é null (dado incompleto).
 */
export function margemSimulada(input: { totalCents: number; custoCents: number | undefined; feesPercent: number }): number | null {
  return estimatedProfitCents({ priceCents: input.totalCents, costCents: input.custoCents, feesPercent: input.feesPercent });
}

/** Texto da regra do lucro estimado, mostrado nas telas de financeiro, visão geral e relatórios. */
export function regraLucroTexto(feesPercent: number): string {
  return `Lucro estimado = preço − custo − despesas unitárias − taxas (${feesPercent.toLocaleString('pt-BR')}% do preço) − descontos concedidos. Frete não entra. Custo e despesas são os do dia da venda; em pedido antigo, os atuais da peça. Devoluções saem das vendas e do lucro no dia em que são registradas. O custo de uma peça só volta ao lucro quando ela volta ao estoque: pedido estornado antes do envio sai inteiro da conta, e na troca entra o custo da peça nova que sai.`;
}

// ---------------------------------------------------------------- Lançamentos (P-49)

export interface ResumoLancamentos {
  custosFixosCents: number;
  custosVariaveisCents: number;
  entradasCents: number;
  saidasCents: number;
  reservasCents: number;
  /** Entradas menos saídas, custos e reservas. */
  saldoLivreCents: number;
  quantidade: number;
}

/** Soma os lançamentos no intervalo de datas civis (AAAA-MM-DD, inclusive). */
export function resumoLancamentos(entries: FinanceEntry[], de?: string, ate?: string): ResumoLancamentos {
  const dentro = entries.filter((e) => (!de || e.date >= de) && (!ate || e.date <= ate));
  const soma = (kind: FinanceEntry['kind']) =>
    dentro.filter((e) => e.kind === kind).reduce((acc, e) => acc + e.amountCents, 0);
  const custosFixosCents = soma('custo_fixo');
  const custosVariaveisCents = soma('custo_variavel');
  const entradasCents = soma('entrada');
  const saidasCents = soma('saida');
  const reservasCents = soma('reserva');
  return {
    custosFixosCents,
    custosVariaveisCents,
    entradasCents,
    saidasCents,
    reservasCents,
    saldoLivreCents: entradasCents - saidasCents - custosFixosCents - custosVariaveisCents - reservasCents,
    quantidade: dentro.length,
  };
}

// ---------------------------------------------------------------- Conciliação simples (P-50)

export type TipoDivergencia =
  | 'conciliacao_pendente'
  | 'valor_recebido_diferente'
  | 'estorno_sem_referencia'
  | 'valor_divergente'
  | 'cancelado_com_pagamento'
  | 'contestacao_aberta';

export interface Divergencia {
  orderId: string;
  number: number;
  tipo: TipoDivergencia;
  texto: string;
}

export const DIVERGENCIA_LABEL: Record<TipoDivergencia, string> = {
  // Vale para pagamento depois do vencimento, segundo pagamento e aviso com outro valor: o histórico do pedido diz qual.
  conciliacao_pendente: 'Pagamento a conferir no pedido',
  valor_recebido_diferente: 'Pagamento com valor diferente do total: aceite ou devolva no pedido',
  estorno_sem_referencia: 'Estornado sem identificador de estorno',
  valor_divergente: 'Total não bate com subtotal, desconto e frete',
  cancelado_com_pagamento: 'Cancelado com pagamento aprovado (falta estorno)',
  contestacao_aberta: 'Cobrança em contestação',
};

/** O total que os preços, os descontos e o frete do pedido somam. */
function totalPelasPartesCents(o: Pick<Order, 'subtotalCents' | 'discountCents' | 'shippingCents'>): number {
  return Math.max(0, o.subtotalCents - o.discountCents + o.shippingCents);
}

/**
 * Valor de venda do pedido: quanto a loja recebeu por ele, com frete. Vendas, ticket, lucro, conciliação e o total de cada
 * cliente leem daqui. Quando entrou um valor diferente do total, vale o que entrou (valorPago): a mais, a diferença
 * devolvida aparece nas devoluções; a menos e aceito, o total do pedido já foi igualado ao recebido.
 */
export function valorDaVendaCents(o: Pick<Order, 'totalCents' | 'received'>): number {
  return valorPago(o);
}

/** O que foi recebido a mais ou a menos que a soma das partes do pedido. Entra no lucro. */
export function diferencaRecebidaCents(o: Pick<Order, 'totalCents' | 'received' | 'subtotalCents' | 'discountCents' | 'shippingCents'>): number {
  return valorDaVendaCents(o) - totalPelasPartesCents(o);
}

/** Confere pedidos contra os valores registrados. Não altera nada. */
export function conciliarPedidos(orders: Order[]): Divergencia[] {
  const achados: Divergencia[] = [];
  for (const o of orders) {
    const base = { orderId: o.id, number: o.number };
    const recebido = recebimentoEmAberto(o);
    if (recebido) {
      const texto = `Entraram ${formatBRL(recebido.amountCents)} e o total é ${formatBRL(o.totalCents)}: aceite ou devolva no pedido`;
      achados.push({ ...base, tipo: 'valor_recebido_diferente', texto });
    } else if (o.reconciliationNeeded) {
      achados.push({ ...base, tipo: 'conciliacao_pendente', texto: DIVERGENCIA_LABEL.conciliacao_pendente });
    }
    if (o.payment.status === 'estornado' && !o.estornoRef) {
      achados.push({ ...base, tipo: 'estorno_sem_referencia', texto: DIVERGENCIA_LABEL.estorno_sem_referencia });
    }
    if (o.totalCents !== totalPelasPartesCents(o) && o.payment.status !== 'pendente') {
      achados.push({ ...base, tipo: 'valor_divergente', texto: DIVERGENCIA_LABEL.valor_divergente });
    }
    if (o.fulfillment === 'cancelado' && o.payment.status === 'aprovado') {
      achados.push({ ...base, tipo: 'cancelado_com_pagamento', texto: DIVERGENCIA_LABEL.cancelado_com_pagamento });
    }
    const contestada = contestacaoAberta(o);
    if (contestada) {
      achados.push({ ...base, tipo: 'contestacao_aberta', texto: `${DIVERGENCIA_LABEL.contestacao_aberta}: ${formatBRL(contestada.amountCents)}` });
    }
  }
  return achados;
}

export interface MovimentoDoPedido {
  /** Total pago, quando a compra é do intervalo. */
  vendaCents: number;
  /** O que voltou ao cliente dentro do intervalo, de compra nova ou antiga. */
  devolvidoCents: number;
  /** O que sai do lucro: a devolução sem o frete, que nunca entrou nele, menos o custo das unidades que voltaram ao estoque. */
  devolvidoSemFreteCents: number;
  /** O pedido foi estornado por inteiro no intervalo sem que nada saísse da loja: o custo e as taxas voltam junto. */
  desfeito: boolean;
}

/** Custo e despesa das unidades, no dia da venda. Pedido antigo, que não guardou o custo, conta zero. */
function custoGuardado(itens: OrderItem[]): number {
  return itens.reduce((soma, i) => soma + (i.unitCostCents === undefined ? 0 : i.unitCostCents + (i.unitExpenseCents ?? 0)) * i.qty, 0);
}

const foiPago = (o: Order) => o.payment.status === 'aprovado' || o.payment.status === 'estornado';

/** Quanto um pedido soma e tira das vendas em [desde, ate). A venda conta no dia da compra; a devolução, no dia do registro. */
export function movimentoDoPedido(o: Order, desde = -Infinity, ate = Infinity): MovimentoDoPedido {
  const vazio = { vendaCents: 0, devolvidoCents: 0, devolvidoSemFreteCents: 0, desfeito: false };
  if (!foiPago(o)) return vazio;
  const dentro = (iso: string) => { const t = Date.parse(iso); return t >= desde && t < ate; };
  const registradas = (o.refunds ?? []).map((r) => ({ at: r.at, amountCents: r.amountCents }));
  // Estorno anterior ao registro por valor: conta no dia da própria compra.
  const semRegistro = totalDevolvido(o) - registradas.reduce((soma, r) => soma + r.amountCents, 0);
  const devolucoes = semRegistro > 0 ? [{ at: o.createdAt, amountCents: semRegistro }, ...registradas] : registradas;
  const valorCents = valorDaVendaCents(o);
  const m = { ...vazio, vendaCents: dentro(o.createdAt) ? valorCents : 0 };
  const produtosCents = valorCents - o.shippingCents;
  let acumulado = 0;
  for (const d of devolucoes) {
    const antes = Math.min(acumulado, produtosCents);
    acumulado += d.amountCents;
    if (!dentro(d.at)) continue;
    m.devolvidoCents += d.amountCents;
    m.devolvidoSemFreteCents += Math.min(acumulado, produtosCents) - antes;
    if (acumulado < valorCents || o.fulfillment !== 'cancelado') continue;
    if (o.packages?.some((p) => !!p.shippedAt)) m.devolvidoSemFreteCents -= custoGuardado(itensQueNaoSairam(o));
    else m.desfeito = true;
  }
  for (const c of o.returnedCosts ?? []) if (dentro(c.at)) m.devolvidoSemFreteCents -= c.amountCents;
  return m;
}

export interface ResumoConciliacao {
  recebidoCents: number;
  devolvidoCents: number;
  emContestacaoCents: number;
  /** Recebido menos devolvido. O valor em contestação ainda está nele. */
  liquidoCents: number;
}

/** Dinheiro dos pedidos, pelo mesmo registro que a página de cada um mostra. */
export function resumoConciliacao(orders: Order[]): ResumoConciliacao {
  const pagos = orders.filter(foiPago);
  const recebidoCents = pagos.reduce((soma, o) => soma + valorDaVendaCents(o), 0);
  const devolvidoCents = pagos.reduce((soma, o) => soma + totalDevolvido(o), 0);
  const emContestacaoCents = pagos.reduce((soma, o) => soma + Math.min(contestacaoAberta(o)?.amountCents ?? 0, restanteADevolver(o)), 0);
  return { recebidoCents, devolvidoCents, emContestacaoCents, liquidoCents: recebidoCents - devolvidoCents };
}
