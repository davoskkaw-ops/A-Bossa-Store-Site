// Modelo de dados compartilhado por vitrine, compra, gestão e estúdio.
// Todos os valores monetários ficam em centavos (inteiros). Nunca use float para dinheiro.

export type Department = 'feminino' | 'masculino' | 'complementos';

export type OptionKey = 'color' | 'size' | 'volume';

export type ProductStatus = 'rascunho' | 'publicado' | 'arquivado';

export type ArtKind =
  | 'blazer'
  | 'camisa'
  | 'calca'
  | 'vestido'
  | 'bolsa'
  | 'relogio'
  | 'perfume'
  | 'acessorio'
  | 'camiseta'
  | 'cinto';

export interface ProductImage {
  id: string;
  /** 'frente' = peça em repouso; 'corpo' = foto no modelo. */
  kind: 'frente' | 'corpo';
  alt: string;
  art: ArtKind;
  /** Quando true, a imagem é um marcador provisório e deve ser substituída pelo painel. */
  placeholder: boolean;
  /** Cor da peça mostrada na foto. Sem cor, a foto vale para todas as cores. */
  color?: string;
}

export interface Variant {
  sku: string;
  color?: string;
  size?: string;
  volume?: string;
  /** Estoque físico total. Disponível = stock - reserved. */
  stock: number;
  /** Quantidade reservada por tentativas de pagamento em aberto. */
  reserved: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand: string;
  description: string;
  details: string[];
  care: string;
  category: string;
  department: Department;
  /** Quando true, aparece em Feminino e em Masculino sem duplicar estoque. */
  unisex: boolean;
  isNew: boolean;
  status: ProductStatus;
  tags: string[];
  optionKeys: OptionKey[];
  priceCents: number;
  /** Custo unitário para cálculo de margem. Ausente = dado incompleto. */
  costCents?: number;
  /** Família olfativa (perfumes). */
  olfactoryFamily?: string;
  /** Material principal (relógios e acessórios). */
  material?: string;
  /** Diâmetro da caixa em milímetros (relógios). */
  diameterMm?: number;
  /** Caimento descrito para a peça (vestuário). */
  fit?: string;
  images: ProductImage[];
  variants: Variant[];
  createdAt: string;
  updatedAt: string;
}

export interface LookHotspot {
  n: number;
  productId: string;
  /** Posição relativa na imagem (0 a 1). */
  x: number;
  y: number;
  /** Posição específica para celular, quando a foto é enquadrada de outra forma. */
  mobile?: { x: number; y: number };
}

export interface Look {
  id: string;
  title: string;
  alt: string;
  art: ArtKind;
  hotspots: LookHotspot[];
  /** Pode aparecer no carrossel de abertura. */
  published: boolean;
  order: number;
}

export interface HeroMoment {
  id: string;
  productId: string;
  /** Ordem de exibição na abertura (1 a 4). */
  order: number;
  alt: string;
  published: boolean;
}

export type Role = 'cliente' | 'gestao' | 'expedicao' | 'estudio';

export interface Address {
  id: string;
  label: string;
  cep: string;
  street: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  uf: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  roles: Role[];
  favorites: string[];
  addresses: Address[];
  createdAt: string;
  /** Conta desativada: não entra e nenhuma sessão vale, mas os dados são mantidos. */
  disabledAt?: string;
}

/** Sessão de acesso guardada no servidor. O cookie carrega só o id (sid); revogar vale na hora. */
export interface SessionRecord {
  id: string;
  userId: string;
  createdAt: string;
  revokedAt?: string;
}

export type PaymentMethod = 'pix' | 'cartao';

export type PaymentStatus = 'pendente' | 'aprovado' | 'recusado' | 'expirado' | 'estornado';

export type FulfillmentStatus =
  | 'a_separar'
  | 'em_separacao'
  | 'embalado'
  | 'enviado'
  | 'entregue'
  | 'cancelado';

export interface OrderItem {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  optionsLabel: string;
  unitPriceCents: number;
  qty: number;
}

export interface OrderEvent {
  at: string;
  actor: string;
  text: string;
}

export type PackingStepKey =
  | 'conferencia'
  | 'fotos_produtos'
  | 'caixa_aberta'
  | 'caixa_fechada';

export interface PackingPhoto {
  id: string;
  step: 'fotos_produtos' | 'caixa_aberta' | 'caixa_fechada';
  /** Para fotos_produtos: produto e variante fotografados. */
  sku?: string;
  label: string;
  takenAt: string;
}

export interface Packing {
  checkedSkus: string[];
  photos: PackingPhoto[];
  /** Estado parcial salvo para retomar após falha de conexão. */
  lastSavedAt?: string;
  released: boolean;
}

export interface Order {
  id: string;
  number: number;
  customerId: string;
  customerName: string;
  items: OrderItem[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  couponCode?: string;
  /** Valores de desconto separados, para registro: Pix e cupom. */
  pixDiscountCents?: number;
  couponDiscountCents?: number;
  /** Telefone com DDD informado no checkout (somente dígitos). */
  customerPhone?: string;
  address: Address;
  shippingLabel: string;
  payment: {
    method: PaymentMethod;
    status: PaymentStatus;
    providerRef: string;
    idempotencyKey: string;
    pixCopyPaste?: string;
    /** QR Code do Pix como data URL (PNG). Gerado a partir do copia e cola, ou vindo do provedor. */
    qrCodeImage?: string;
    expiresAt?: string;
  };
  fulfillment: FulfillmentStatus;
  /** Reserva de estoque ativa até este horário. Ausente quando não há reserva em aberto. */
  reservationExpiresAt?: string;
  /** true depois que o pagamento aprovado baixou o estoque. */
  stockConsumed: boolean;
  /** Fica true quando o pagamento chega depois da liberação do estoque e precisa de conciliação. */
  reconciliationNeeded: boolean;
  /** Entrega com proteção (embalagem extra), exige foto da proteção aplicada. */
  needsProtection: boolean;
  trackingCode?: string;
  packing: Packing;
  events: OrderEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  code: string;
  percent?: number;
  fixedCents?: number;
  minSubtotalCents: number;
  expiresAt: string;
  active: boolean;
}

export type ContentChannel = 'instagram' | 'tiktok' | 'google_ads' | 'meta_ads';

export type ContentJobStatus =
  | 'na_fila'
  | 'gerando'
  | 'pronto_para_revisao'
  | 'aprovado'
  | 'rejeitado'
  | 'agendado'
  | 'publicado'
  | 'falhou';

export interface ContentVersion {
  id: string;
  caption: string;
  assetAlt: string;
  art: ArtKind;
  createdAt: string;
}

export interface ContentJob {
  id: string;
  productId: string;
  channels: ContentChannel[];
  format: 'post' | 'video_vertical' | 'anuncio';
  status: ContentJobStatus;
  versions: ContentVersion[];
  /** Uma única refação é permitida por tarefa. */
  regenerationsUsed: number;
  approvedBy?: string;
  scheduledAt?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type CampaignStatus =
  | 'rascunho'
  | 'aguardando_aprovacao'
  | 'aprovada'
  | 'ativa'
  | 'pausada'
  | 'bloqueada';

export interface Campaign {
  id: string;
  name: string;
  channel: 'google_ads' | 'meta_ads';
  productId?: string;
  objective: string;
  audience: string;
  startAt?: string;
  endAt?: string;
  dailyBudgetCents: number;
  /** Aprovação de verba: responsável, valor e limite, preenchidos no momento da autorização. */
  budgetAuthorization?: {
    by: string;
    dailyBudgetCents: number;
    limitCents: number;
    at: string;
  };
  status: CampaignStatus;
  statusReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SiteSettings {
  pixDiscountPercent: number;
  discountsAccumulate: boolean;
  lowStockThreshold: number;
  localDeliveryCents: number;
  localDeliveryCep: { from: string; to: string };
  freeShippingFromCents: number | null;
}

export interface AuditEntry {
  at: string;
  actor: string;
  area: 'pedidos' | 'estoque' | 'produtos' | 'vitrine' | 'conteudo' | 'campanhas' | 'conta' | 'config' | 'integracoes';
  text: string;
}

/** Estado completo do armazenamento de demonstração. */
export interface StoreState {
  products: Product[];
  looks: Look[];
  hero: HeroMoment[];
  users: UserAccount[];
  orders: Order[];
  nextOrderNumber: number;
  coupons: Coupon[];
  contentJobs: ContentJob[];
  campaigns: Campaign[];
  settings: SiteSettings;
  processedWebhookEvents: string[];
  audit: AuditEntry[];
  /** Sessões de acesso. Ausente em estados antigos da prévia: trate como lista vazia. */
  sessions: SessionRecord[];
}
