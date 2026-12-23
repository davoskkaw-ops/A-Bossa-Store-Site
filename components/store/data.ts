// Leituras da vitrine para páginas do servidor. Nunca devolve custo, rascunho ou dados de outro cliente.
import 'server-only';
import { read } from '@/lib/data/repository';
import type { Address, ArtKind, Order, Product } from '@/lib/data/types';
import { FULFILLMENT_LABEL, PAYMENT_LABEL, isOpenForCustomer } from '@/lib/domain/orders';

export async function loadPublishedProducts(): Promise<Product[]> {
  return read((s) => s.products.filter((p) => p.status === 'publicado'));
}

export async function loadPublishedProductBySlug(slug: string): Promise<Product | null> {
  return read((s) => s.products.find((p) => p.slug === slug && p.status === 'publicado') ?? null);
}

export async function loadStoreSettings(): Promise<{
  pixDiscountPercent: number;
  lowStockThreshold: number;
}> {
  return read((s) => ({
    pixDiscountPercent: s.settings.pixDiscountPercent,
    lowStockThreshold: s.settings.lowStockThreshold,
  }));
}

export async function loadAccountAddresses(userId: string): Promise<Address[]> {
  return read((s) => (s.users.find((u) => u.id === userId)?.addresses ?? []).map((a) => ({ ...a })));
}

export async function loadFavoriteIds(userId: string): Promise<string[]> {
  return read((s) => [...(s.users.find((u) => u.id === userId)?.favorites ?? [])]);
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
  pixCopyPaste?: string;
  pixQrCodeImage?: string;
  pixExpiresAt?: string;
  fulfillment: Order['fulfillment'];
  fulfillmentLabel: string;
  isOpen: boolean;
  items: { name: string; optionsLabel: string; qty: number; unitPriceCents: number }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  shippingLabel: string;
  trackingCode?: string;
  address: Omit<Address, 'id'>;
  events: { at: string; text: string }[];
}

export function toOrderView(o: Order): OrderView {
  return {
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    paymentMethod: o.payment.method,
    paymentStatus: o.payment.status,
    paymentLabel: PAYMENT_LABEL[o.payment.status],
    pixCopyPaste: o.payment.method === 'pix' ? o.payment.pixCopyPaste : undefined,
    pixQrCodeImage: o.payment.method === 'pix' ? o.payment.qrCodeImage : undefined,
    pixExpiresAt: o.payment.method === 'pix' ? o.payment.expiresAt : undefined,
    fulfillment: o.fulfillment,
    fulfillmentLabel: FULFILLMENT_LABEL[o.fulfillment],
    isOpen: isOpenForCustomer(o),
    items: o.items.map((i) => ({ name: i.name, optionsLabel: i.optionsLabel, qty: i.qty, unitPriceCents: i.unitPriceCents })),
    subtotalCents: o.subtotalCents,
    discountCents: o.discountCents,
    shippingCents: o.shippingCents,
    totalCents: o.totalCents,
    shippingLabel: o.shippingLabel,
    trackingCode: o.trackingCode,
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
    events: o.events.map((e) => ({ at: e.at, text: e.text })),
  };
}

/** Pedidos do próprio cliente, do mais recente para o mais antigo. */
export async function loadOwnOrders(userId: string): Promise<OrderView[]> {
  return read((s) =>
    s.orders
      .filter((o) => o.customerId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toOrderView),
  );
}

/** Um pedido só é devolvido se pertencer ao cliente indicado. Caso contrário, null. */
export async function loadOwnOrder(userId: string, orderId: string): Promise<OrderView | null> {
  return read((s) => {
    const o = s.orders.find((x) => x.id === orderId && x.customerId === userId);
    return o ? toOrderView(o) : null;
  });
}

export async function loadGuestOrder(orderId: string, guestId: string, guestToken: string): Promise<OrderView | null> {
  return read((s) => {
    const o = s.orders.find((x) => x.id === orderId && x.customerId === guestId && x.guestToken === guestToken);
    return o ? toOrderView(o) : null;
  });
}
