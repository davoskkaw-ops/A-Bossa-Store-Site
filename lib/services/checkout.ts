// Fechamento do pedido: valida a sacola, cota frete, calcula totais, reserva estoque e cria o pagamento.
// O preço vem sempre do servidor. A sacola do navegador é só uma lista de variantes e quantidades.
// Uma compra é um pedido só: confirmar de novo a mesma sacola ou tentar outra vez abre, no máximo, outra
// tentativa de pagamento no mesmo pedido.
import { write } from '@/lib/data/repository';
import type { Address, Order, OrderItem, Product, StoreState, Variant } from '@/lib/data/types';
import { type CartLine, MAX_QTY_PER_LINE } from '@/lib/domain/cart';
import { isFailedAttempt } from '@/lib/domain/orders';
import { exigeProtecao } from '@/lib/domain/packing';
import { opcoesDeParcelas } from '@/lib/domain/parcelas';
import { PRAZO_DO_PAGAMENTO_MIN } from '@/lib/domain/prazos';
import { computeTotals, itensParaCupom, usosDoCupomPorCliente, type Totals } from '@/lib/domain/pricing';
import { recebimentoEmAberto } from '@/lib/domain/recebimento';
import { cotarRetirada, ENDERECO_DA_RETIRADA, instrucoesDeRetirada } from '@/lib/domain/retirada';
import { quoteShipping } from '@/lib/domain/shipping';
import { reserveStock, releaseReservation, type StockItem } from '@/lib/domain/stock';
import {
  arquivarTentativa,
  compraIgualJaPaga,
  linhasDoPedido,
  mesmoEndereco,
  pedidoDaMesmaCompra,
  pedidoEmAberto,
  podeTentarDeNovo,
} from '@/lib/domain/tentativas';
import { cancelCharge, createPixCharge, paymentsMode } from '@/lib/payments/provider';
import { encerrarCobranca } from './cancelamento';
import { prepararEmail } from './emails-pedido';
import { expireOverduePixInState, recordIntegrationAlert, releaseOverdueReservationsInState } from './payments';

export interface CheckoutInput {
  customer: { id: string; name: string; email: string; phone?: string };
  lines: CartLine[];
  /** Nova tentativa de um pedido do próprio cliente: valem os itens dele, e não os da sacola. */
  pedidoId?: string;
  address: Address;
  /** Retirada combinada, quando a loja oferece: sem frete, e o endereço informado não é guardado no pedido. */
  retirada?: boolean;
  method: 'pix' | 'cartao';
  /** Parcelas no cartão. Ausente = à vista. */
  installments?: number;
  couponCode?: string;
  idempotencyKey: string;
  /** A pessoa já viu que esta mesma sacola foi paga há pouco e quer outro pedido igual. */
  confirmarRepetida?: boolean;
  /** Total que o cliente viu na revisão. Se o servidor calcular outro valor, nenhum pedido é criado. */
  expectedTotalCents?: number;
  now: Date;
  env?: NodeJS.ProcessEnv;
}

export const FAILED_ATTEMPT_MESSAGE =
  'Este pagamento não foi concluído. Tente de novo: a sacola e os dados de entrega foram mantidos.';

export interface Shortage {
  productId: string;
  variantId: string;
  name: string;
  requested: number;
  available: number;
}

export type CheckoutSuccess = {
  ok: true;
  orderId: string;
  orderNumber: number;
  duplicate: boolean;
  /** A mesma compra já esperava pagamento: a confirmação levou ao pedido aberto, sem criar nem cobrar outro. */
  jaAberto?: true;
  totals: Totals;
  paymentStatus: Order['payment']['status'];
  pix?: { copyPaste: string; qrCodeImage?: string; expiresAt: string; simulated: boolean };
};

export type CheckoutResult =
  | CheckoutSuccess
  | {
      ok: false;
      errors: string[];
      shortages?: Shortage[];
      /** Preenchido quando o total mudou: a tela leva o cliente de volta ao pagamento com o novo valor. */
      totalChanged?: { totalCents: number };
      /** Esta mesma sacola já foi paga há pouco: nada é criado sem uma confirmação própria. */
      jaComprada?: { orderId: string; orderNumber: number };
      /** true quando a tentativa anterior falhou: o cliente deve gerar uma nova chave e tentar de novo. */
      retryable?: boolean;
    };

function resolveLines(
  state: StoreState,
  lines: CartLine[],
): { items: OrderItem[]; stock: StockItem[]; subtotalCents: number; errors: string[] } {
  const errors: string[] = [];
  const items: OrderItem[] = [];
  const stock: StockItem[] = [];
  let subtotalCents = 0;
  if (lines.length === 0) errors.push('A sacola está vazia.');
  for (const line of lines) {
    const product: Product | undefined = state.products.find((p) => p.id === line.productId && p.status === 'publicado');
    const variant: Variant | undefined = product?.variants.find((v) => v.sku === line.variantId);
    if (!product || !variant) {
      errors.push('Um item da sacola não está mais disponível e foi retirado da compra.');
      continue;
    }
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY_PER_LINE) {
      errors.push(`Quantidade inválida para ${product.name}.`);
      continue;
    }
    const optionsLabel = [variant.color, variant.size, variant.volume].filter(Boolean).join(' · ');
    items.push({
      productId: product.id,
      variantId: variant.sku,
      sku: variant.sku,
      name: product.name,
      optionsLabel,
      unitPriceCents: product.priceCents,
      // Custo do dia da venda: mudar a peça depois não muda o lucro deste pedido.
      unitCostCents: product.costCents,
      unitExpenseCents: product.unitExpenseCents,
      qty: line.qty,
    });
    stock.push({ productId: product.id, variantId: variant.sku, qty: line.qty });
    subtotalCents += product.priceCents * line.qty;
  }
  return { items, stock, subtotalCents, errors };
}

function itensDeEstoque(order: Order): StockItem[] {
  return order.items.map((i) => ({ productId: i.productId, variantId: i.sku, qty: i.qty }));
}

/** Resposta para uma confirmação que já tem pedido: nada é criado nem reservado de novo. */
function respostaDoPedido(o: Order, simulated: boolean): CheckoutSuccess {
  const pixDiscountCents = o.pixDiscountCents ?? 0;
  const couponDiscountCents = o.couponDiscountCents ?? 0;
  return {
    ok: true,
    orderId: o.id,
    orderNumber: o.number,
    duplicate: true,
    totals: {
      subtotalCents: o.subtotalCents,
      shippingCents: o.shippingCents,
      pixDiscountCents,
      couponDiscountCents,
      discountCents: o.discountCents,
      discountSource: pixDiscountCents > 0 ? 'pix' : couponDiscountCents > 0 ? 'cupom' : 'nenhum',
      totalCents: o.totalCents,
    },
    paymentStatus: o.payment.status,
    pix: o.payment.pixCopyPaste
      ? {
          copyPaste: o.payment.pixCopyPaste,
          qrCodeImage: o.payment.qrCodeImage,
          expiresAt: o.payment.expiresAt ?? '',
          simulated,
        }
      : undefined,
  };
}

/** Pede ao provedor que encerre o Pix trocado por outra tentativa. Se falhar, a gestão é avisada. */
async function encerrarPixTrocado(providerRef: string, orderNumber: number, env: NodeJS.ProcessEnv): Promise<void> {
  try {
    await cancelCharge(providerRef, env);
  } catch {
    await recordIntegrationAlert(
      `Pedido #${orderNumber}: o Pix da tentativa anterior não pôde ser encerrado e ainda pode ser pago.`,
      new Date(),
    );
  }
}

export async function createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const env = input.env ?? process.env;
  const simulated = paymentsMode(env) === 'simulado';

  // Fase 1, numa escrita só: libera reservas vencidas, marca Pix vencidos, checa idempotência,
  // valida, cota frete, calcula totais e reserva estoque. Nada entre a checagem e a reserva pode intercalar.
  type Phase1 =
    | { kind: 'erro'; errors: string[]; shortages?: Shortage[]; totalChanged?: { totalCents: number }; jaComprada?: { orderId: string; orderNumber: number }; retryable?: boolean }
    | { kind: 'duplicado'; result: CheckoutSuccess }
    | { kind: 'novo'; orderId: string; orderNumber: number; pixExpiry: Date; totals: Totals; pixTrocado?: string };

  const phase1: Phase1 = await write((state): Phase1 => {
    releaseOverdueReservationsInState(state, input.now);
    expireOverduePixInState(state, input.now);

    // Idempotência: a mesma chave devolve o pedido já criado, mesmo que outra tentativa já tenha tomado o lugar dela.
    // Tentativa recusada ou expirada não é reaproveitada.
    const existing = state.orders.find(
      (o) =>
        o.payment.idempotencyKey === input.idempotencyKey ||
        o.previousPayments?.some((t) => t.idempotencyKey === input.idempotencyKey),
    );
    if (existing) {
      if (existing.customerId !== input.customer.id) return { kind: 'erro', errors: ['Tentativa inválida.'] };
      if (recebimentoEmAberto(existing)) return { kind: 'duplicado', result: { ...respostaDoPedido(existing, simulated), jaAberto: true } };
      if (isFailedAttempt(existing)) return { kind: 'erro', errors: [FAILED_ATTEMPT_MESSAGE], retryable: true };
      return { kind: 'duplicado', result: respostaDoPedido(existing, simulated) };
    }

    // Pedido desta compra: o indicado em "Tentar de novo" ou o que já existe com a mesma sacola.
    let anterior: Order | null;
    if (input.pedidoId) {
      anterior = state.orders.find((o) => o.id === input.pedidoId && o.customerId === input.customer.id) ?? null;
      if (!anterior) return { kind: 'erro', errors: ['Pedido não encontrado.'] };
      if (anterior.payment.status === 'aprovado') return { kind: 'duplicado', result: respostaDoPedido(anterior, simulated) };
      if (!recebimentoEmAberto(anterior) && !pedidoEmAberto(anterior, input.now) && !podeTentarDeNovo(anterior)) {
        return { kind: 'erro', errors: ['Este pedido foi encerrado. Leve as peças de volta à sacola para fazer outra compra.'] };
      }
    } else {
      anterior = pedidoDaMesmaCompra(state.orders, input.customer.id, input.lines, input.now);
    }
    // Já entrou dinheiro neste pedido e a loja está decidindo: outra cobrança agora seria paga em dobro.
    if (anterior && recebimentoEmAberto(anterior)) {
      return { kind: 'duplicado', result: { ...respostaDoPedido(anterior, simulated), jaAberto: true } };
    }
    const aberto = anterior && pedidoEmAberto(anterior, input.now) ? anterior : null;
    // Cartão em processamento: outra cobrança agora poderia ser paga duas vezes.
    if (aberto?.payment.method === 'cartao') {
      return { kind: 'duplicado', result: { ...respostaDoPedido(aberto, simulated), jaAberto: true } };
    }
    if (!input.pedidoId && !aberto && !input.confirmarRepetida) {
      const paga = compraIgualJaPaga(state.orders, input.customer.id, input.lines, input.now);
      if (paga) {
        return {
          kind: 'erro',
          errors: [`Esta mesma sacola já foi paga no pedido #${paga.number}. Nada foi cobrado agora.`],
          jaComprada: { orderId: paga.id, orderNumber: paga.number },
        };
      }
    }
    const lines = input.pedidoId && anterior ? linhasDoPedido(anterior) : input.lines;

    if (input.method === 'cartao' && !simulated) {
      return { kind: 'erro', errors: ['Pagamento com cartão ainda não está conectado nesta versão. Use Pix.'] };
    }

    const resolved = resolveLines(state, lines);
    if (resolved.errors.length) return { kind: 'erro', errors: resolved.errors };

    const retirada = input.retirada === true;
    const address = retirada ? ENDERECO_DA_RETIRADA : input.address;
    const quote = retirada ? cotarRetirada(state.settings) : quoteShipping(address.cep, resolved.subtotalCents, state.settings);
    if (quote.status !== 'ok') return { kind: 'erro', errors: [quote.message] };

    const coupon = input.couponCode
      ? state.coupons.find((c) => c.code.toLowerCase() === input.couponCode!.trim().toLowerCase()) ?? null
      : null;
    const totals = computeTotals({
      subtotalCents: resolved.subtotalCents,
      shippingCents: quote.priceCents,
      method: input.method,
      coupon,
      couponCode: input.couponCode,
      settings: state.settings,
      now: input.now,
      itens: itensParaCupom(state.products, lines),
      // O próprio pedido não conta como uso: ele já é esta compra.
      usosDoCliente: input.couponCode
        ? usosDoCupomPorCliente(state.orders.filter((o) => o !== anterior), input.couponCode, input.customer.id)
        : 0,
    });
    if (totals.couponError) return { kind: 'erro', errors: [totals.couponError] };

    if (input.expectedTotalCents !== undefined && input.expectedTotalCents !== totals.totalCents) {
      return {
        kind: 'erro',
        errors: ['O total mudou desde a revisão do pedido. Confira o novo valor antes de confirmar.'],
        totalChanged: { totalCents: totals.totalCents },
      };
    }

    const parcelas = input.method === 'cartao' ? input.installments ?? 1 : undefined;
    if (parcelas !== undefined && !opcoesDeParcelas(totals.totalCents, state.settings.installments).some((p) => p.n === parcelas)) {
      return { kind: 'erro', errors: ['Este número de parcelas não vale mais para o total da compra. Escolha as parcelas de novo.'] };
    }

    const cupomInformado = coupon?.code;
    if (
      aberto &&
      aberto.payment.method === input.method &&
      aberto.totalCents === totals.totalCents &&
      aberto.requestedCoupon === cupomInformado &&
      !!aberto.pickup === retirada &&
      mesmoEndereco(aberto.address, address)
    ) {
      aberto.customerName = input.customer.name;
      aberto.customerPhone = input.customer.phone;
      return { kind: 'duplicado', result: { ...respostaDoPedido(aberto, simulated), jaAberto: true } };
    }

    // A reserva da tentativa anterior sai antes de entrar a nova, na mesma escrita: a compra nunca reserva duas vezes.
    const livres = anterior?.reservationExpiresAt ? releaseReservation(state.products, itensDeEstoque(anterior)) : state.products;
    const reserved = reserveStock(livres, resolved.stock);
    if (!reserved.ok) {
      const shortages: Shortage[] = reserved.shortages.map((s) => {
        const p = livres.find((x) => x.id === s.productId)!;
        const v = p.variants.find((x) => x.sku === s.variantId);
        return {
          productId: s.productId,
          variantId: s.variantId,
          name: p.name,
          requested: s.qty,
          available: Math.max(0, (v?.stock ?? 0) - (v?.reserved ?? 0)),
        };
      });
      return {
        kind: 'erro',
        errors: ['Algum item não tem estoque suficiente agora. Ajuste a sacola e tente de novo.'],
        shortages,
      };
    }
    state.products = reserved.products;

    const now = input.now;
    const pixExpiry = new Date(now.getTime() + PRAZO_DO_PAGAMENTO_MIN * 60_000);
    const at = now.toISOString();
    const compra = {
      customerName: input.customer.name,
      customerPhone: input.customer.phone,
      items: resolved.items,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      pixDiscountCents: totals.pixDiscountCents,
      couponDiscountCents: totals.couponDiscountCents,
      shippingCents: totals.shippingCents,
      totalCents: totals.totalCents,
      couponCode: totals.couponDiscountCents > 0 ? coupon?.code : undefined,
      requestedCoupon: cupomInformado,
      address,
      shippingLabel: quote.label,
      pickup: retirada ? { instructions: instrucoesDeRetirada(state.settings)! } : undefined,
      payment: {
        method: input.method,
        status: 'pendente',
        providerRef: '',
        idempotencyKey: input.idempotencyKey,
        expiresAt: input.method === 'pix' ? pixExpiry.toISOString() : undefined,
        installments: parcelas,
      },
      fulfillment: 'a_separar',
      needsProtection: exigeProtecao(resolved.items, state.products),
      reservationExpiresAt: pixExpiry.toISOString(),
      updatedAt: at,
    } satisfies Partial<Order>;

    if (anterior) {
      const trocada = arquivarTentativa(anterior, at);
      Object.assign(anterior, compra);
      anterior.events.push({
        at,
        actor: 'cliente',
        text: `Nova tentativa de pagamento por ${input.method === 'pix' ? 'Pix' : 'cartão'}. Aguardando pagamento.`,
      });
      if (input.method === 'cartao') prepararEmail(state, anterior, 'pedido_recebido', now);
      return {
        kind: 'novo',
        orderId: anterior.id,
        orderNumber: anterior.number,
        pixExpiry,
        totals,
        pixTrocado: aberto ? trocada.providerRef || undefined : undefined,
      };
    }

    const number = state.nextOrderNumber;
    state.nextOrderNumber += 1;
    const id = `ord-${number}`;
    const order: Order = {
      id,
      number,
      customerId: input.customer.id,
      ...compra,
      stockConsumed: false,
      reconciliationNeeded: false,
      packing: { checkedSkus: [], photos: [], released: false },
      events: [{ at, actor: 'cliente', text: 'Pedido criado. Aguardando pagamento.' }],
      createdAt: at,
    };
    state.orders.push(order);
    // No Pix, o aviso só existe depois que o código foi gerado: se a geração falha, não há pedido a pagar.
    if (input.method === 'cartao') prepararEmail(state, order, 'pedido_recebido', now);
    return { kind: 'novo', orderId: id, orderNumber: number, pixExpiry, totals };
  });

  if (phase1.kind === 'erro') {
    const { errors, shortages, totalChanged, jaComprada, retryable } = phase1;
    return { ok: false, errors, shortages, totalChanged, jaComprada, retryable };
  }
  if (phase1.kind === 'duplicado') return phase1.result;

  const { orderId, orderNumber, totals } = phase1;
  if (phase1.pixTrocado) await encerrarPixTrocado(phase1.pixTrocado, orderNumber, env);

  // Fase 2: cobrança. Falha aqui libera a reserva; o pedido fica recusado e a tentativa pode ser refeita com nova chave.
  if (input.method === 'pix') {
    try {
      const charge = await createPixCharge(
        {
          orderId,
          orderNumber,
          amountCents: totals.totalCents,
          payerEmail: input.customer.email,
          expiresAt: phase1.pixExpiry,
          idempotencyKey: input.idempotencyKey,
        },
        env,
      );
      const situacao = await write((s): 'atual' | 'trocada' | 'cancelada' => {
        const o = s.orders.find((x) => x.id === orderId)!;
        // Outra tentativa entrou enquanto o Pix era gerado: a referência fica no histórico, e este Pix é encerrado.
        if (o.payment.idempotencyKey !== input.idempotencyKey) {
          const trocada = o.previousPayments?.find((t) => t.idempotencyKey === input.idempotencyKey);
          if (trocada) trocada.providerRef = charge.providerRef;
          return 'trocada';
        }
        o.payment.providerRef = charge.providerRef;
        // Pedido cancelado enquanto o Pix era gerado: o código não é mostrado, e a cobrança é encerrada.
        if (o.cancelledAt) {
          o.chargeToClose = { ref: charge.providerRef };
          return 'cancelada';
        }
        o.payment.pixCopyPaste = charge.copyPaste;
        o.payment.qrCodeImage = charge.qrCodeImage;
        o.payment.expiresAt = charge.expiresAt;
        o.events.push({ at: new Date().toISOString(), actor: 'pagamento', text: charge.simulated ? 'Pix gerado em modo de simulação.' : 'Pix gerado.' });
        prepararEmail(s, o, 'pedido_recebido', input.now);
        return 'atual';
      });
      if (situacao === 'trocada') await encerrarPixTrocado(charge.providerRef, orderNumber, env);
      if (situacao === 'cancelada') {
        await encerrarCobranca(orderId, charge.providerRef, new Date(), env);
        return { ok: false, errors: ['Este pedido foi cancelado antes de o Pix ficar pronto. Nada foi cobrado.'], retryable: true };
      }
      return {
        ok: true,
        orderId,
        orderNumber,
        duplicate: false,
        totals,
        paymentStatus: 'pendente',
        pix: { copyPaste: charge.copyPaste, qrCodeImage: charge.qrCodeImage, expiresAt: charge.expiresAt, simulated: charge.simulated },
      };
    } catch {
      await write((s) => {
        const o = s.orders.find((x) => x.id === orderId)!;
        if (o.payment.idempotencyKey !== input.idempotencyKey || o.cancelledAt) return;
        if (o.reservationExpiresAt) s.products = releaseReservation(s.products, itensDeEstoque(o));
        o.reservationExpiresAt = undefined;
        o.payment.status = 'recusado';
        o.fulfillment = 'cancelado';
        o.events.push({ at: new Date().toISOString(), actor: 'pagamento', text: 'Não foi possível gerar o Pix. Estoque liberado.' });
      });
      return {
        ok: false,
        errors: ['Não foi possível gerar o Pix agora. Sua sacola foi mantida. Tente novamente.'],
        retryable: true,
      };
    }
  }

  return { ok: true, orderId, orderNumber, duplicate: false, totals, paymentStatus: 'pendente' };
}
