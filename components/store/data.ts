// Leituras da vitrine para páginas do servidor. Nunca devolve custo, rascunho ou dados de outro cliente.
import 'server-only';
import { read } from '@/lib/data/repository';
import type { Address, ArtKind, Order, Product, SupportMessage, TextosDoAviso } from '@/lib/data/types';
import type { CartLine } from '@/lib/domain/cart';
import { srcPrincipal } from '@/lib/domain/fotos';
import { eventosParaCliente } from '@/lib/domain/historico-cliente';
import { isOpenForCustomer, PAYMENT_LABEL, rotuloDaExpedicao } from '@/lib/domain/orders';
import { linhasDoPedido, podeTentarDeNovo } from '@/lib/domain/tentativas';
import { recebimentoEmAberto } from '@/lib/domain/recebimento';
import { totalDevolvido } from '@/lib/domain/reembolso';
import { instrucoesDeRetirada } from '@/lib/domain/retirada';
import { formasAceitas } from '@/lib/domain/textos';
import { avisosPedidosPor } from '@/lib/services/reposicao';
import { AVISOS, LINKS, publicado } from '@/lib/services/textos';

export async function loadPublishedProducts(): Promise<Product[]> {
  return read((s) => s.products.filter((p) => p.status === 'publicado'));
}

export async function loadPublishedProductBySlug(slug: string): Promise<Product | null> {
  return read((s) => s.products.find((p) => p.slug === slug && p.status === 'publicado') ?? null);
}

export async function loadStoreSettings(): Promise<{
  /** Zero quando a loja não aceita Pix: nenhuma tela promete um desconto que não existe. */
  pixDiscountPercent: number;
  /** Formas de pagamento que a compra oferece. */
  formas: { pix: boolean; cartao: boolean };
  lowStockThreshold: number;
  /** Textos do "Avisar quando voltar". */
  avisos: TextosDoAviso;
  /** Instruções da retirada combinada, ou null quando a loja não oferece. */
  retirada: string | null;
}> {
  return read((s) => {
    const formas = formasAceitas(publicado(s, LINKS).meios);
    return {
      pixDiscountPercent: formas.pix ? s.settings.pixDiscountPercent : 0,
      formas,
      lowStockThreshold: s.settings.lowStockThreshold,
      avisos: publicado(s, AVISOS),
      retirada: instrucoesDeRetirada(s.settings),
    };
  });
}

export async function loadAccountAddresses(userId: string): Promise<Address[]> {
  return read((s) => (s.users.find((u) => u.id === userId)?.addresses ?? []).map((a) => ({ ...a })));
}

export async function loadFavoriteIds(userId: string): Promise<string[]> {
  return read((s) => [...(s.users.find((u) => u.id === userId)?.favorites ?? [])]);
}

/** Variações desta peça para as quais o e-mail da conta já pediu aviso de reposição. */
export async function loadAvisosPedidos(email: string, productId: string): Promise<string[]> {
  return read((s) => avisosPedidosPor(s, email, productId));
}

export async function loadFavoriteProducts(userId: string): Promise<Product[]> {
  return read((s) => {
    const ids = s.users.find((u) => u.id === userId)?.favorites ?? [];
    return ids
      .map((id) => s.products.find((p) => p.id === id && p.status === 'publicado'))
      .filter((p): p is Product => Boolean(p));
  });
}

/** Looks publicados que usam a peça (para "Combinações"). Só dados de vitrine. */
export interface LookLink {
  id: string;
  title: string;
  art: ArtKind;
  /** Fotografia do look (caminho-base, recorte). */
  src?: string;
  alt: string;
  hotspotNumber: number;
}

export async function loadLooksWithProduct(productId: string): Promise<LookLink[]> {
  return read((s) =>
    s.looks
      .filter((l) => l.published && l.hotspots.some((h) => h.productId === productId))
      .sort((a, b) => a.order - b.order)
      .map((l) => ({
        id: l.id,
        title: l.title,
        art: l.art,
        src: l.src,
        alt: l.alt,
        hotspotNumber: l.hotspots.find((h) => h.productId === productId)?.n ?? 1,
      })),
  );
}

export interface OrderView {
  id: string;
  number: number;
  createdAt: string;
  paymentMethod: 'pix' | 'cartao';
  paymentStatus: Order['payment']['status'];
  paymentLabel: string;
  /** Parcelas escolhidas no cartão. Ausente no Pix. */
  parcelas?: number;
  pixCopyPaste?: string;
  pixQrCodeImage?: string;
  pixExpiresAt?: string;
  fulfillment: Order['fulfillment'];
  fulfillmentLabel: string;
  isOpen: boolean;
  /** Pagamento recusado ou vencido, sem cancelamento: a pessoa pode pagar de novo no mesmo pedido. */
  podeTentarDeNovo: boolean;
  cancelado: boolean;
  /** Cancelado, mas o provedor ainda não confirmou que a cobrança foi encerrada. */
  cobrancaAberta: boolean;
  /** Itens como linhas da sacola, para saber se ela ainda é a desta compra. */
  linhas: CartLine[];
  /** src = foto da peça na cor comprada (caminho-base); slug = página da peça. Ausentes se a peça saiu do catálogo. */
  items: { name: string; optionsLabel: string; qty: number; unitPriceCents: number; src?: string; slug?: string }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  /** Entrou um valor diferente do total e a loja ainda não decidiu. Ausente = nada em conferência. */
  recebidoDiferente?: { recebidoCents: number; totalCents: number };
  /** Pago, mas a loja ainda confere o pedido antes de separar (pagamento que chegou depois do prazo). */
  emConciliacao: boolean;
  /** Quanto já voltou ao cliente. 0 = nada foi devolvido. */
  devolvidoCents: number;
  shippingLabel: string;
  trackingCode?: string;
  /** Instruções da retirada combinada. Ausente = entrega no endereço. */
  retirada?: string;
  address: Omit<Address, 'id'>;
  events: { at: string; text: string }[];
}

/** Foto e página de cada item: lidas do catálogo atual, pela cor da variação comprada. */
function fotoDoItem(i: Order['items'][number], produtos: readonly Product[]): { src?: string; slug?: string } {
  const p = produtos.find((x) => x.id === i.productId);
  if (!p) return {};
  const cor = p.variants.find((v) => v.sku === i.sku || v.sku === i.variantId)?.color;
  return { src: srcPrincipal(p.images, cor), slug: p.status === 'publicado' ? p.slug : undefined };
}

export function toOrderView(o: Order, produtos: readonly Product[] = []): OrderView {
  const recebido = recebimentoEmAberto(o);
  return {
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    paymentMethod: o.payment.method,
    paymentStatus: o.payment.status,
    paymentLabel: recebido ? 'Em conferência' : PAYMENT_LABEL[o.payment.status],
    parcelas: o.payment.installments,
    pixCopyPaste: o.payment.method === 'pix' && !recebido ? o.payment.pixCopyPaste : undefined,
    pixQrCodeImage: o.payment.method === 'pix' && !recebido ? o.payment.qrCodeImage : undefined,
    pixExpiresAt: o.payment.method === 'pix' ? o.payment.expiresAt : undefined,
    fulfillment: o.fulfillment,
    fulfillmentLabel: rotuloDaExpedicao(o.fulfillment, !!o.pickup),
    isOpen: isOpenForCustomer(o),
    podeTentarDeNovo: podeTentarDeNovo(o),
    cancelado: !!o.cancelledAt,
    cobrancaAberta: !!o.chargeToClose,
    linhas: linhasDoPedido(o),
    items: o.items.map((i) => ({
      name: i.name,
      optionsLabel: i.optionsLabel,
      qty: i.qty,
      unitPriceCents: i.unitPriceCents,
      ...fotoDoItem(i, produtos),
    })),
    subtotalCents: o.subtotalCents,
    discountCents: o.discountCents,
    shippingCents: o.shippingCents,
    totalCents: o.totalCents,
    recebidoDiferente: recebido && { recebidoCents: recebido.amountCents, totalCents: recebido.orderTotalCents },
    emConciliacao: o.reconciliationNeeded,
    devolvidoCents: totalDevolvido(o),
    shippingLabel: o.shippingLabel,
    trackingCode: o.trackingCode,
    retirada: o.pickup?.instructions,
    address: {
      label: o.address.label,
      cep: o.address.cep,
      street: o.address.street,
      number: o.address.number,
      complement: o.address.complement,
      district: o.address.district,
      city: o.address.city,
      uf: o.address.uf,
    },
    // Histórico na linguagem de quem compra: sem anotações internas da equipe e com a peça pelo nome.
    events: eventosParaCliente(
      o.events.filter((e) => !e.soGestao).map((e) => ({ at: e.at, text: e.text })),
      Object.fromEntries(o.items.map((i) => [i.sku, i.name])),
    ),
  };
}

/** Pedidos do próprio cliente, do mais recente para o mais antigo. */
export async function loadOwnOrders(userId: string): Promise<OrderView[]> {
  return read((s) =>
    s.orders
      .filter((o) => o.customerId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => toOrderView(o, s.products)),
  );
}

/** Um pedido só é devolvido se pertencer ao cliente indicado. Caso contrário, null. */
export async function loadOwnOrder(userId: string, orderId: string): Promise<OrderView | null> {
  return read((s) => {
    const o = s.orders.find((x) => x.id === orderId && x.customerId === userId);
    return o ? toOrderView(o, s.products) : null;
  });
}

/** Mensagem de atendimento como a própria pessoa a vê: protocolo, assunto, texto e a resposta da equipe. */
export interface MensagemView {
  id: string;
  protocolo?: string;
  tema: SupportMessage['tema'];
  body: string;
  attachment?: SupportMessage['attachment'];
  status: SupportMessage['status'];
  createdAt: string;
  reply?: { text: string; at: string };
}

/** Mensagens de atendimento da própria conta, da mais recente para a mais antiga. */
export async function loadOwnMessages(userId: string): Promise<MensagemView[]> {
  return read((s) =>
    s.messages
      .filter((m) => m.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => ({
        id: m.id,
        protocolo: m.protocolo,
        tema: m.tema,
        body: m.body,
        attachment: m.attachment,
        status: m.status,
        createdAt: m.createdAt,
        reply: m.reply ? { text: m.reply.text, at: m.reply.at } : undefined,
      })),
  );
}
