// Modelo de dados compartilhado por vitrine, compra, gestão e estúdio.
// Todos os valores monetários ficam em centavos (inteiros). Nunca use float para dinheiro.
import type { CartLine } from '@/lib/domain/cart';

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
  /** Dimensões em pixels, quando conhecidas. Ausentes = não medidas. */
  width?: number;
  height?: number;
  /** Autorização de uso registrada pela equipe. Ausente ou false = não importar para o estúdio. */
  autorizada?: boolean;
  /**
   * Caminho-base da fotografia, sem tamanho nem extensão (ex.: "/fotos/camisa-linho/repouso").
   * Os tamanhos disponíveis ficam em lib/fotos.gen.ts. Ausente = peça ainda sem fotografia.
   */
  src?: string;
  /** Recorte com transparência real (PNG): a peça aparece sem fundo, com sombra própria. */
  recorte?: boolean;
  /** Foto recortada que a gestão enviou para a abertura. Uma por peça, sempre com `recorte`. */
  paraAbertura?: boolean;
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
  /** Peso da variação em gramas (expedição). */
  weightGrams?: number;
  /** Dimensões da embalagem em centímetros. */
  dimensionsCm?: { length: number; width: number; height: number };
  /** Estoque mínimo desta variação. Quando ausente, vale o limiar global das configurações. */
  minStock?: number;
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
  /** Despesas unitárias (embalagem, separação etc.) somadas ao custo na sugestão de preço. */
  unitExpenseCents?: number;
  /** A caixa desta peça leva proteção extra: a expedição só libera com a foto da proteção aplicada. */
  needsProtection?: boolean;
  images: ProductImage[];
  variants: Variant[];
  createdAt: string;
  updatedAt: string;
}

/** Pedido de aviso de reposição de uma variação esgotada, com a autorização de quem pediu (guia, página 9). */
export interface RestockRequest {
  id: string;
  productId: string;
  /** Código (SKU) da variação esgotada. */
  variantId: string;
  email: string;
  /** Texto da autorização aceita na tela. */
  authorization: string;
  /** Conta de quem pediu, quando havia sessão aberta. */
  userId?: string;
  createdAt: string;
  /** Quando o e-mail "Sua peça voltou" ficou pronto. Ausente = aguardando estoque. */
  emailPreparedAt?: string;
}

/** E-mail "Sua peça voltou", pronto na caixa de saída. Como nos pedidos, nada é enviado daqui. */
export interface RestockEmail {
  /** Pedido de aviso que a gerou: um pedido não prepara duas. */
  requestId: string;
  productId: string;
  variantId: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  status: 'nao_enviada';
  createdAt: string;
}

/** Enquadramento da foto: escala (1 = original, até 3) e deslocamento relativo à foto (-0,5 a 0,5). */
export interface Enquadramento {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Posição da foto por tela, em percentual de 0 a 100: da esquerda para a direita e do alto para a base. 50 é o centro. */
export interface PosicaoFoto {
  desktop: { x: number; y: number };
  mobile: { x: number; y: number };
}

export interface LookHotspot {
  n: number;
  productId: string;
  /** Posição relativa à imagem (0 a 1), no computador. */
  x: number;
  y: number;
  /** Posição relativa à imagem (0 a 1) no celular. Ausente = usa x e y. */
  mobile?: { x: number; y: number };
  /** Cor da peça que aparece na foto: o painel "Neste look" abre com ela. Ausente = primeira cor da peça. */
  color?: string;
  /** Miniatura desta peça no painel "Neste look" (caminho-base da foto). Ausente = foto principal do produto. */
  thumb?: string;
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
  /** Enquadramento da foto no computador. Ausente = original. */
  frame?: Enquadramento;
  /** Enquadramento da foto no celular. Ausente = usa frame. */
  frameMobile?: Enquadramento;
  /** Versão móvel conferida antes da publicação. */
  mobileChecked?: boolean;
  /** Fotografia de corpo inteiro da composição (caminho-base, recorte com transparência). */
  src?: string;
  /** A foto mostra o corpo inteiro. false = enquadramento parcial (pendência de fotografia). */
  corpoInteiro?: boolean;
  /** Edição de um look publicado que ainda não foi à loja. Ausente = sem rascunho pendente. */
  draft?: LookVersao;
}

/** O que a gestão edita em um look. */
export type LookVersao = Pick<Look, 'title' | 'alt' | 'hotspots' | 'frame' | 'frameMobile'>;

export interface HeroMoment {
  id: string;
  productId: string;
  /** Ordem de exibição na abertura (1 a 4). */
  order: number;
  alt: string;
  published: boolean;
  /** Recorte por tela: desloca a peça a partir do eixo. Ausente = centro (50%, 50%). */
  objectPosition?: PosicaoFoto;
  /** Recorte transparente da peça na abertura (caminho-base). Ausente = usa o recorte principal do produto. */
  src?: string;
  /** Altura da peça em relação à do blazer (1 = mesma altura). Ajusta o peso visual de cada momento. */
  escala?: number;
  /** A foto de origem corta a peça na base (ex.: pulseira do relógio): a borda inferior se dissolve no fundo. */
  fundeBase?: boolean;
}

/** Recorte transparente de uma peça na abertura, com o ajuste de peso visual. */
export type RecorteDaAbertura = Pick<HeroMoment, 'escala' | 'fundeBase'> & {
  src: string;
  /** Largura dividida pela altura, na foto enviada pelo painel. Ausente = a do conjunto de fotos da loja. */
  proporcao?: number;
};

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

export interface CustomerPreferences {
  canais: { email: boolean; whatsapp: boolean };
  alertas: { precoBaixou: boolean; reposicao: boolean; sacolaAbandonada: boolean };
  /** Limite de frequência dos avisos automáticos. */
  frequencia: 'semanal' | 'mensal';
}

/** Verificação em duas etapas de uma conta interna. Nada daqui sai do servidor. */
export interface TwoFactor {
  /** Segredo do aplicativo autenticador, em Base32. */
  secret: string;
  enabledAt: string;
  /** Passo (30 segundos) do último código aceito: ele não vale de novo. */
  lastStep: number;
  /** Hash de cada código de recuperação ainda não usado. */
  recoveryHashes: string[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  roles: Role[];
  favorites: string[];
  /** Sacola guardada na conta, a mesma em qualquer navegador. Ausente = vazia. */
  cart?: CartLine[];
  addresses: Address[];
  /** Preferências de canal e de alerta. Ausente = padrão (ver lib/domain/preferences.ts). */
  preferences?: CustomerPreferences;
  /** Verificação em duas etapas (contas internas). Ausente = desligada. */
  twoFactor?: TwoFactor;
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
  /** Quando a sessão passou pela verificação em duas etapas. Ausente = entrou só com a senha. */
  verifiedAt?: string;
  /** Segredo mostrado na tela de ligar ou trocar o aplicativo, ainda sem confirmação. Vale só nesta sessão. */
  twoFactorSetup?: { secret: string; createdAt: string };
}

/** Entrada à espera do segundo passo: a senha conferiu e ainda não há sessão. */
export interface PendingEntry {
  id: string;
  userId: string;
  expiresAt: string;
  /** Códigos errados nesta tentativa. */
  attempts: number;
}

/** Tentativa contada no limite por endereço IP. Nunca guarda e-mail, senha ou código. */
export interface AccessAttempt {
  ip: string;
  /** 'entrada' = senha ou código de entrada errado; 'codigo' = pedido de código de cadastro ou de nova senha. */
  kind: 'entrada' | 'codigo';
  at: string;
}

/** Falhas seguidas de uma conta, na senha ou no código da segunda etapa. Guarda um resumo do e-mail, nunca o e-mail. */
export interface AccountFailures {
  account: string;
  kind: 'senha' | 'codigo';
  /** Horários das falhas até começar a espera. */
  times: string[];
  /** Patamar da espera: 0 = ainda sem espera. */
  level: number;
  /** Até quando nada é conferido. Só existe a partir do patamar 1. */
  until?: string;
}

/**
 * Código de verificação do cadastro. Guarda só o hash do código, nunca o código.
 * A conta é criada depois de validar: até lá, o nome e o hash da senha ficam aqui.
 */
export interface EmailVerificationRecord {
  id: string;
  email: string;
  name: string;
  /** Senha já com hash. Sai do registro ao validar, cancelar ou substituir o código (ver removerSenha). */
  passwordHash?: string;
  codeHash: string;
  createdAt: string;
  expiresAt: string;
  attempts: number;
  /** Usado para validar, ou substituído por reenvio ou correção de e-mail. Não vale mais depois disso. */
  usedAt?: string;
  /** Para que o código serve. Ausente: cadastro. Um código de uma finalidade não vale na outra. */
  finalidade?: 'cadastro' | 'recuperacao';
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
  /** Custo da unidade no dia da venda. Ausente em pedido antigo: o lucro usa o custo atual da peça. */
  unitCostCents?: number;
  /** Despesa unitária (embalagem, separação) no dia da venda. Ausente em pedido antigo: usa a atual da peça. */
  unitExpenseCents?: number;
}

export interface OrderEvent {
  at: string;
  actor: string;
  text: string;
  /** Anotação só da gestão: a expedição e o cliente não recebem. */
  soGestao?: true;
  /** Preenchido quando `text` traz valor em dinheiro, que é da gestão e do próprio cliente. Os outros papéis leem esta frase. */
  semValor?: string;
}

export type PackingStepKey =
  | 'conferencia'
  | 'fotos_produtos'
  | 'caixa_aberta'
  | 'caixa_fechada';

/** Foto que já foi a atual e deu lugar a outra. Fica no mesmo lugar privado. */
export interface PhotoVersion {
  id: string;
  takenAt: string;
  /** Quem enviou. Ausente em fotos anteriores a este registro. */
  by?: string;
  dataUrl?: string;
}

/** Abertura de um original da expedição: quem, qual foto e quando. */
export interface PhotoAccess {
  orderId: string;
  photoId: string;
  /** Nome da foto na hora do acesso. */
  photo: string;
  userId: string;
  actor: string;
  at: string;
  from: 'registro' | 'ampliada' | 'pedido' | 'versao' | 'relatorio';
}

export interface PackingPhoto {
  id: string;
  step: 'fotos_produtos' | 'caixa_aberta' | 'caixa_fechada';
  /** Para fotos_produtos: produto e variante fotografados. */
  sku?: string;
  label: string;
  takenAt: string;
  /**
   * Imagem comprimida (data URL, até 300 KB). Só é gravada quando o armazenamento de fotos está
   * disponível, ou seja, na prévia (simulação). Fora dela a foto é recusada.
   */
  dataUrl?: string;
  /** Quem enviou. Ausente em fotos anteriores a este registro. */
  by?: string;
  /** Versões anteriores desta foto, da mais nova à mais antiga (no máximo cinco). */
  previous?: PhotoVersion[];
}

export interface Packing {
  /** Peças com todas as unidades conferidas. */
  checkedSkus: string[];
  /** Unidades já contadas das peças que ainda não fecharam. */
  checkedQtys?: Record<string, number>;
  photos: PackingPhoto[];
  /** Estado parcial salvo para retomar após falha de conexão. */
  lastSavedAt?: string;
  released: boolean;
}

/** Entrega da própria loja: quem saiu com a caixa, quem registrou a saída e quando. */
export interface Courier {
  name: string;
  by: string;
  at: string;
}

/** Volume independente de um pedido com mais de uma caixa: conferência, fotos, lacre e rastreio próprios. */
export interface Package extends Packing {
  id: string;
  numero: number;
  /** SKUs que estão neste volume. */
  skus: string[];
  /** Unidades de cada SKU nesta caixa. Ausente (divisão antiga) = todas as unidades do pedido. */
  qtys?: Record<string, number>;
  trackingCode?: string;
  /** Preenchido quando o volume é marcado como enviado. */
  shippedAt?: string;
  /** Quem saiu com este volume. Ausente = ainda não saiu, ou foi por transportadora. */
  courier?: Courier;
}

/** Valores e itens de uma tentativa, para saber o que foi cobrado nela. */
export type OrderAmounts = Pick<
  Order,
  'items' | 'subtotalCents' | 'discountCents' | 'pixDiscountCents' | 'couponDiscountCents' | 'shippingCents' | 'totalCents' | 'couponCode'
>;

/** Tentativa de pagamento já encerrada ou trocada por outra, no mesmo pedido. Não guarda o código do Pix. */
export interface PaymentAttempt extends OrderAmounts {
  method: PaymentMethod;
  status: PaymentStatus;
  providerRef: string;
  idempotencyKey: string;
  expiresAt?: string;
  installments?: number;
  /** Como a pessoa ia receber nesta tentativa. Volta a valer se ela for a paga e a forma tiver mudado depois. */
  delivery?: Pick<Order, 'address' | 'shippingLabel' | 'pickup'>;
  endedAt: string;
}

/** Valor devolvido ao cliente, no todo ou em parte. O id vem do envio que o criou e impede registro repetido. */
export interface Refund {
  id: string;
  amountCents: number;
  reason: string;
  actor: string;
  at: string;
  /** Identificador desta devolução no provedor de pagamento. */
  providerRef?: string;
}

/** Pagamento aprovado pelo provedor com valor diferente do total do pedido. Nenhum centavo dele fica sem destino. */
export interface ReceivedPayment {
  /** Quanto de fato entrou. */
  amountCents: number;
  /** Total do pedido quando o aviso chegou. */
  orderTotalCents: number;
  at: string;
  /** Pagamentos somados em amountCents, pelo identificador do provedor: o mesmo não soma duas vezes. */
  refs: string[];
  /** Ausente = à espera da gestão: o pedido não vence nem aceita outra cobrança. */
  decision?: { result: 'aceito' | 'devolvido'; by: string; at: string; reason: string };
}

/** Cobrança que o comprador contestou no banco ou no provedor. Só a gestão registra e vê. */
export interface Dispute {
  id: string;
  amountCents: number;
  reason: string;
  /** Dia em que o provedor avisou, no formato AAAA-MM-DD. */
  notifiedOn: string;
  openedBy: string;
  openedAt: string;
  /** Pagamento contestado, quando o aviso chegou sozinho do provedor. Ausente = registrada pela gestão. */
  providerRef?: string;
  /** Expedição liberada pela gestão com a contestação ainda aberta. */
  release?: { by: string; at: string; reason: string };
  /** Ausente = aberta. Quando a loja perde, o valor entra em refunds. */
  closed?: { by: string; at: string; result: 'ganhou' | 'perdeu'; note: string };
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
  /** Retirada combinada, com as instruções mostradas na compra. Ausente = entrega no endereço. */
  pickup?: { instructions: string };
  /** Transportadora que posta o pedido e devolve um código de rastreio. Ausente = a própria loja entrega, ou é retirada. */
  carrier?: string;
  payment: {
    method: PaymentMethod;
    status: PaymentStatus;
    providerRef: string;
    idempotencyKey: string;
    pixCopyPaste?: string;
    /** QR Code do Pix como data URL (PNG). Gerado a partir do copia e cola, ou vindo do provedor. */
    qrCodeImage?: string;
    expiresAt?: string;
    /** Parcelas escolhidas no cartão (1 = à vista). Ausente no Pix. */
    installments?: number;
  };
  /** Preenchido quando o valor recebido não foi o total. O valor pago do pedido é valorPago (lib/domain/recebimento). */
  received?: ReceivedPayment;
  /** Cobrança de pedido cancelado que o provedor ainda não confirmou como encerrada: ela ainda pode ser paga. */
  chargeToClose?: { ref: string };
  /** Desconto dado pela loja ao aceitar um pagamento a menos. Já está somado em discountCents. */
  storeDiscountCents?: number;
  /** Tentativas anteriores desta compra, da mais antiga para a mais nova. Ausente = só houve uma. */
  previousPayments?: PaymentAttempt[];
  /** Cupom que a pessoa aplicou, mesmo quando o desconto do Pix foi maior. A nova tentativa parte dele. */
  requestedCoupon?: string;
  /** Devoluções de dinheiro, da mais antiga para a mais nova. Ausente = nada foi devolvido. */
  refunds?: Refund[];
  /** Custo das unidades repostas numa troca ou devolução, menos o das que saíram na troca. Soma ao lucro no dia do registro. */
  returnedCosts?: { protocolo: string; at: string; amountCents: number }[];
  /** Contestações da cobrança, da mais antiga para a mais nova. Ausente = nenhuma. */
  disputes?: Dispute[];
  /** Preenchido quando a pessoa ou a equipe cancelou o pedido: ele não recebe nova tentativa. */
  cancelledAt?: string;
  fulfillment: FulfillmentStatus;
  /** Reserva de estoque ativa até este horário; no cartão em processamento, até a resposta. Ausente = sem reserva. */
  reservationExpiresAt?: string;
  /** true depois que o pagamento aprovado baixou o estoque. */
  stockConsumed: boolean;
  /** Fica true quando o pagamento chega depois da liberação do estoque e precisa de conciliação. */
  reconciliationNeeded: boolean;
  /** Entrega com proteção (embalagem extra), exige foto da proteção aplicada. */
  needsProtection: boolean;
  /** Quem ligou a exigência na separação. Ausente = ela veio de uma peça do pedido. */
  protectionAddedBy?: string;
  trackingCode?: string;
  /** Quem saiu com o pedido de um volume só, na entrega da própria loja. Com volumes, fica em cada um. */
  courier?: Courier;
  /** Identificador, no provedor de pagamento, da devolução que completou o estorno. Ausente = a gestão ainda precisa informar. */
  estornoRef?: string;
  /** Registro de um volume só (pedido comum). Com mais de um volume, o registro fica em packages. */
  packing: Packing;
  /** Volumes independentes. Ausente quando o pedido tem um volume só (usa packing e trackingCode). */
  packages?: Package[];
  events: OrderEvent[];
  createdAt: string;
  updatedAt: string;
}

/**
 * E-mail pronto sobre um pedido. A loja ainda não tem serviço de envio: a mensagem fica guardada, com a situação real,
 * e não sai daqui.
 */
export interface OrderEmail {
  /** Evento que a gerou: o mesmo evento repetido não prepara outra. */
  id: string;
  kind: 'pedido_recebido' | 'pagamento_confirmado' | 'envio' | 'entrega' | 'devolucao';
  orderId: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  status: 'nao_enviada';
  createdAt: string;
}

/** Mensagem sobre a situação de uma troca ou devolução, na mesma caixa de saída. */
export type ProtocolEmail = Omit<OrderEmail, 'kind'> & { kind: 'protocolo' };

export interface Coupon {
  code: string;
  percent?: number;
  fixedCents?: number;
  minSubtotalCents: number;
  /** Início da validade. Ausente = vale desde já. */
  startsAt?: string;
  expiresAt: string;
  active: boolean;
  /** Usos máximos por cliente. Ausente = sem limite. */
  perCustomerLimit?: number;
  /** Categorias elegíveis. Ausente ou vazio = todos os itens. */
  categories?: string[];
}

export type ContentChannel = 'instagram' | 'tiktok' | 'google_ads' | 'meta_ads';

export type ContentJobStatus =
  | 'na_fila'
  | 'gerando'
  | 'pronto_para_revisao'
  | 'aprovado'
  | 'rejeitado'
  | 'agendado'
  | 'pausado'
  | 'publicado'
  | 'falhou';

/** Quadro em que a peça aparece: vídeo, post, anúncio da Meta ou anúncio do Google. */
export type QuadroDaPeca = 'vertical' | 'retrato' | 'quadrado' | 'horizontal';

/** Posição da peça no quadro, de 0 a 100 (50 = no eixo), e aproximação da foto em percentual (100 = sem aproximar). */
export interface EnquadramentoDaPeca {
  x: number;
  y: number;
  zoom: number;
}

export interface ContentVersion {
  id: string;
  /** Legenda, que é o texto principal da peça. */
  caption: string;
  assetAlt: string;
  art: ArtKind;
  /** Fotografia usada nesta versão (caminho-base). Ausente = produto sem foto. */
  src?: string;
  createdAt: string;
  /** Editor: texto na peça, capa, duração em segundos e ordem das cenas. Ausentes nas versões geradas. */
  texto?: string;
  capa?: string;
  duracaoSeg?: number;
  ordemCenas?: string[];
  /** Enquadramento escolhido no editor para cada quadro. Ausente = recorte padrão do formato. */
  enquadramentos?: Partial<Record<QuadroDaPeca, EnquadramentoDaPeca>>;
  /** Anúncios: título, descrição, chamada e página de destino, só com dados do produto. */
  titulo?: string;
  descricao?: string;
  chamada?: string;
  paginaDestino?: string;
  /** Dados do produto no momento da geração. */
  disponibilidade?: number;
  link?: string;
  /** Quantas fotos do produto têm autorização de uso registrada. */
  fotosAutorizadas?: number;
  /** Versão de origem quando esta foi criada no editor, e quem editou. */
  origemVersaoId?: string;
  editadaPor?: string;
  /** Quem recusou esta versão, por quê e quando. Fica na versão para a próxima não herdar o motivo. */
  rejeicao?: { por: string; motivo: string; em: string };
}

/** Envio da peça a um canal. Só a confirmação do canal, com identificador e horário, conta como publicada. */
export interface PublicacaoNoCanal {
  channel: ContentChannel;
  situacao: 'enviando' | 'falhou' | 'confirmada';
  /** Vai em toda tentativa de envio deste canal, para a peça não sair duas vezes. */
  chave: string;
  tentativas: number;
  /** Última tentativa: quem pediu e quando. */
  por: string;
  em: string;
  motivo?: string;
  confirmacao?: { id: string; em: string };
}

export interface ContentJob {
  id: string;
  productId: string;
  /** Origem da tarefa: produto, coleção (ainda sem modelo no catálogo) ou campanha. */
  origem?: 'produto' | 'colecao' | 'campanha';
  campaignId?: string;
  channels: ContentChannel[];
  format: 'post' | 'video_vertical' | 'anuncio';
  status: ContentJobStatus;
  versions: ContentVersion[];
  /** Quantas vezes a peça foi refeita. Só histórico: refazer não tem limite. */
  regenerationsUsed: number;
  approvedBy?: string;
  /** Versão escolhida na aprovação. Calendário e biblioteca usam esta versão. */
  approvedVersionId?: string;
  scheduledAt?: string;
  /** Um registro por canal, a partir da primeira tentativa de publicar. */
  publicacoes?: PublicacaoNoCanal[];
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
  /** Preparação do anúncio: criativos, textos e página de destino (https ou caminho interno). */
  criativos?: string;
  textos?: string;
  paginaDestino?: string;
  /** Aprovação de verba: responsável, valor e limite, preenchidos no momento da autorização. */
  budgetAuthorization?: {
    by: string;
    dailyBudgetCents: number;
    limitCents: number;
    /** Total máximo do período: limite por dia vezes os dias da campanha no momento da autorização. */
    totalCents?: number;
    at: string;
  };
  /** Recusa da verba pelo responsável. Some quando a equipe pede a aprovação de novo. */
  budgetRefusal?: { by: string; reason: string; at: string };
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
  /** Parcelas no cartão: número máximo (1 = só à vista) e valor mínimo de cada uma. Ausente = só à vista. */
  installments?: { readonly max: number; readonly minCents: number };
  /** Retirada combinada. Só aparece na compra ligada e com instruções. Ausente = desligada. */
  pickup?: { readonly enabled: boolean; readonly instructions: string };
  /** Taxas sobre a venda (marketplace, pagamento etc.), em percentual. Usadas no preço sugerido e no lucro. */
  feesPercent?: number;
  /** Margem-alvo por categoria, em percentual. Categoria sem valor = margem incompleta. */
  marginByCategory?: Record<string, number>;
}

/** Meio de pagamento mostrado na loja. Todos são bandeiras de cartão de crédito, menos o Pix. */
export type MeioDePagamento = 'visa' | 'mastercard' | 'elo' | 'amex' | 'hipercard' | 'pix';

/** Links de contato e meios de pagamento. Link vazio leva ao "Fale conosco" da Ajuda. */
export interface LinksDaLoja {
  /** Endereço completo do perfil, conferido no servidor. */
  instagram: string;
  tiktok: string;
  /** Só os números, com DDD. */
  whatsapp: string;
  email: string;
  meios: MeioDePagamento[];
  /** Quem conferiu esta lista com a conta do Mercado Pago, e quando. Mudar a lista desfaz a conferência. */
  conferencia?: { por: string; em: string };
}

export interface PaginaDePolitica {
  title: string;
  paragraphs: string[];
}

export interface PerguntaFrequente {
  id: string;
  question: string;
  /** Vazia na pergunta sobre pagamento: a loja monta a resposta com a lista de meios. */
  answer: string;
}

export interface PoliticasEAjuda {
  politicas: Record<'privacidade' | 'cookies' | 'termos' | 'reembolsos' | 'trocas' | 'entregas', PaginaDePolitica>;
  perguntas: PerguntaFrequente[];
}

/** Textos do "Avisar quando voltar" na página da peça. */
export interface TextosDoAviso {
  autorizacao: string;
  confirmacao: string;
}

/** Parte editável de um modelo de e-mail. Aceita os marcadores do modelo, como {numero_do_pedido}. */
export interface TextoDeEmail {
  assunto: string;
  saudacao: string;
  abertura: string;
  fechamento: string;
}

export type ModeloDeEmail =
  | 'cadastro'
  | 'recuperacao'
  | 'recebido'
  | 'pagamento'
  | 'envio'
  | 'retirada'
  | 'entrega'
  | 'devolucao'
  | 'protocolo-aprovado'
  | 'protocolo-recusado'
  | 'protocolo-concluido'
  | 'reposicao';

/** Sem versão publicada, vale o texto padrão da loja. O rascunho nunca aparece na loja. */
export interface VersoesDeTexto<T> {
  publicado?: T;
  rascunho?: T;
}

export interface TextosDaLoja {
  links?: VersoesDeTexto<LinksDaLoja>;
  politicas?: VersoesDeTexto<PoliticasEAjuda>;
  avisos?: VersoesDeTexto<TextosDoAviso>;
  emails?: Partial<Record<ModeloDeEmail, VersoesDeTexto<TextoDeEmail>>>;
}

/** Mensagem de atendimento do cliente, com resposta da equipe (C-14, C-16). */
export interface SupportMessage {
  id: string;
  /** Protocolo de acompanhamento mostrado ao cliente e à equipe (ATE-AAMMDD-XXXX). */
  protocolo?: string;
  userId: string;
  customerName: string;
  tema: 'pedido' | 'entrega' | 'troca' | 'pagamento' | 'outro';
  orderId?: string;
  body: string;
  attachment?: AttachmentRef;
  status: 'aberta' | 'respondida';
  reply?: { by: string; text: string; at: string };
  createdAt: string;
  updatedAt: string;
}

/** Referência ao arquivo que o cliente anexou. Sem fileId, só o nome e o tamanho foram guardados (registros antigos). */
export interface AttachmentRef {
  name: string;
  sizeBytes: number;
  fileId?: string;
}

/** Arquivo anexado pelo cliente. Fica fora das listas e só sai por /api/anexos, para o dono e a gestão. */
export interface CustomerFile {
  id: string;
  userId: string;
  name: string;
  /** Tipo lido no conteúdo do arquivo, e não na extensão. */
  type: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  base64: string;
  createdAt: string;
}

export interface ExchangeUpdate {
  at: string;
  by: string;
  status: Exchange['status'];
  text?: string;
}

/** Troca ou devolução de parte de um pedido, com protocolo de acompanhamento (C-02, P-11). */
export interface Exchange {
  id: string;
  protocolo: string;
  userId: string;
  orderId: string;
  sku: string;
  qty: number;
  motivo: string;
  /** Ausente nos protocolos antigos, que eram todos de troca. */
  kind?: 'troca' | 'devolucao';
  /** Valor a devolver, calculado pelo servidor quando a devolução foi pedida. */
  refundCents?: number;
  attachment?: AttachmentRef;
  /** Só na troca: a opção da mesma peça que o cliente quer. Ausente nos protocolos em que ele não disse. */
  wanted?: { sku: string; label: string };
  /** Unidades que voltaram em condição de venda, informadas ao concluir. Zero também é resposta. */
  restocked?: { qty: number; by: string; at: string };
  /** Só na troca: a opção da mesma peça que saiu do estoque. Ausente na troca concluída antes deste registro. */
  sent?: { sku: string; label: string; qty: number; by: string; at: string };
  /** Mudanças de situação e respostas da equipe, em ordem. O cliente vê a situação e o texto, nunca o nome de quem respondeu. */
  updates?: ExchangeUpdate[];
  status: 'solicitada' | 'em_analise' | 'aprovada' | 'recusada' | 'concluida';
  createdAt: string;
  updatedAt: string;
}

/** Lançamento financeiro: custos fixos e variáveis, entradas, saídas e reservas (P-49). */
export interface FinanceEntry {
  id: string;
  kind: 'custo_fixo' | 'custo_variavel' | 'entrada' | 'saida' | 'reserva';
  label: string;
  amountCents: number;
  /** Data civil no formato AAAA-MM-DD. */
  date: string;
  actor: string;
  createdAt: string;
}

/** Movimento de estoque por variação (item 22.8). Ajustes, reservas, baixas e devoluções. */
export interface StockMovement {
  id: string;
  sku: string;
  delta: number;
  tipo: 'entrada' | 'saida' | 'devolucao' | 'ajuste' | 'reserva' | 'baixa' | 'liberacao';
  motivo: string;
  ator: string;
  pedidoId?: string;
  criadoEm: string;
}

export interface AuditEntry {
  at: string;
  actor: string;
  area: 'pedidos' | 'estoque' | 'produtos' | 'vitrine' | 'conteudo' | 'campanhas' | 'conta' | 'config' | 'integracoes' | 'acesso';
  text: string;
  /** Só nos alertas de acesso: identifica o alerta para a gestão marcar como visto. */
  id?: string;
  /** Alerta de acesso já visto: quem marcou e quando. */
  seen?: { at: string; by: string };
}

/** Estado completo do armazenamento de demonstração. */
export interface StoreState {
  products: Product[];
  /** Pedidos de aviso de reposição. Ausente em estados antigos: trate como lista vazia. */
  restockRequests?: RestockRequest[];
  looks: Look[];
  hero: HeroMoment[];
  /** Abertura em edição, ainda fora da loja. Ausente = sem rascunho pendente. */
  heroDraft?: HeroMoment[];
  /** Recorte preparado de cada peça que já esteve na abertura, pelo código da peça. Continua disponível depois da troca. */
  heroCutouts?: Record<string, RecorteDaAbertura>;
  /** Último texto alternativo gravado de cada peça que já esteve na abertura, pelo código da peça. Ausente = nenhum. */
  heroAlts?: Record<string, string>;
  users: UserAccount[];
  orders: Order[];
  /** Caixa de saída dos e-mails de pedido. Ausente = nenhum preparado. */
  orderEmails?: (OrderEmail | ProtocolEmail)[];
  /** Arquivos anexados por clientes. Ausente = nenhum. */
  customerFiles?: CustomerFile[];
  nextOrderNumber: number;
  /** Aberturas dos originais da expedição. Ausente = nenhuma. */
  photoAccesses?: PhotoAccess[];
  coupons: Coupon[];
  contentJobs: ContentJob[];
  campaigns: Campaign[];
  settings: SiteSettings;
  /** Textos editados em Configurações. Ausente = todos no padrão. */
  textos?: TextosDaLoja;
  /** Caixa de saída dos avisos de reposição. Ausente = nenhum preparado. */
  restockEmails?: RestockEmail[];
  processedWebhookEvents: string[];
  audit: AuditEntry[];
  /** Sessões de acesso. Ausente em estados antigos da prévia: trate como lista vazia. */
  sessions: SessionRecord[];
  /** Entradas à espera do código da verificação em duas etapas. Ausente = nenhuma. */
  pendingEntries?: PendingEntry[];
  /** Tentativas recentes por endereço IP. Ausente = nenhuma. */
  accessAttempts?: AccessAttempt[];
  /** Falhas seguidas por conta, com a espera em curso. Ausente = nenhuma. */
  accountFailures?: AccountFailures[];
  /** Códigos de verificação do cadastro. Ausente em estados antigos: trate como lista vazia. */
  emailVerifications?: EmailVerificationRecord[];
  messages: SupportMessage[];
  exchanges: Exchange[];
  financeEntries: FinanceEntry[];
  stockMovements: StockMovement[];
}
