// Prévias dos e-mails da loja com um pedido inventado: nenhum dado de cliente entra aqui.
import type { Exchange, ModeloDeEmail, Order, OrderEmail, TextoDeEmail } from '@/lib/data/types';
import { EMAILS_EDITAVEIS } from '@/lib/domain/textos-email';
import type { ModeloEmail } from '@/lib/services/email-moldura';
import { modeloEmailPedido } from '@/lib/services/emails-pedido';
import { modeloEmailProtocolo } from '@/lib/services/emails-protocolo';
import { modeloEmailReposicao } from '@/lib/services/emails-reposicao';
import { modeloEmailCodigo } from '@/lib/services/verificacao-email';

const PEDIDO: Order = {
  id: 'exemplo',
  number: 1234,
  customerId: 'exemplo',
  customerName: 'Cliente de exemplo',
  items: [
    { productId: 'exemplo-1', variantId: 'exemplo-1', sku: 'exemplo-1', name: 'Camisa de linho', optionsLabel: 'Marfim · M', unitPriceCents: 18900, qty: 1 },
    { productId: 'exemplo-2', variantId: 'exemplo-2', sku: 'exemplo-2', name: 'Bolsa de couro', optionsLabel: 'Café', unitPriceCents: 24900, qty: 1 },
  ],
  subtotalCents: 43800,
  discountCents: 0,
  shippingCents: 1200,
  totalCents: 45000,
  address: { id: 'exemplo', label: 'Casa', cep: '50000000', street: 'Rua de exemplo', number: '10', district: 'Bairro', city: 'Recife', uf: 'PE' },
  shippingLabel: 'Entrega local no Recife',
  payment: { method: 'pix', status: 'aprovado', providerRef: '', idempotencyKey: '' },
  fulfillment: 'enviado',
  stockConsumed: true,
  reconciliationNeeded: false,
  needsProtection: false,
  trackingCode: 'AB123456789BR',
  refunds: [{ id: 'exemplo', amountCents: 18900, reason: '', actor: '', at: '' }],
  packing: { checkedSkus: [], photos: [], released: true },
  events: [],
  createdAt: '',
  updatedAt: '',
};

const RETIRADA: Order = { ...PEDIDO, shippingCents: 0, totalCents: 43800, pickup: { instructions: 'Aqui aparecem as instruções de retirada escritas em Configurações.' } };

// Uma devolução, para a prévia mostrar também o valor a devolver.
const PROTOCOLO: Exchange = {
  id: 'exemplo',
  protocolo: 'DEV-261224-EX01',
  userId: 'exemplo',
  orderId: 'exemplo',
  sku: 'exemplo-1',
  qty: 1,
  motivo: '',
  kind: 'devolucao',
  refundCents: 18900,
  status: 'aprovada',
  createdAt: '',
  updatedAt: '',
};

type Gerar = (texto?: TextoDeEmail) => ModeloEmail;

const doPedido = (chave: ModeloDeEmail, kind: OrderEmail['kind'], pedido = PEDIDO): Gerar => (texto) =>
  modeloEmailPedido(pedido, kind, { devolucao: kind === 'devolucao' ? pedido.refunds![0] : undefined }, texto ? { [chave]: texto } : {});

const doProtocolo = (status: 'aprovada' | 'recusada' | 'concluida', resposta = ''): Gerar => (texto) => modeloEmailProtocolo(PEDIDO, { ...PROTOCOLO, status }, status, resposta, texto);

const GERADORES: Record<ModeloDeEmail, Gerar> = {
  cadastro: (texto) => modeloEmailCodigo('482619', 'cadastro', texto),
  recuperacao: (texto) => modeloEmailCodigo('482619', 'recuperacao', texto),
  recebido: doPedido('recebido', 'pedido_recebido'),
  pagamento: doPedido('pagamento', 'pagamento_confirmado'),
  envio: doPedido('envio', 'envio'),
  retirada: doPedido('retirada', 'envio', RETIRADA),
  entrega: doPedido('entrega', 'entrega'),
  devolucao: doPedido('devolucao', 'devolucao'),
  'protocolo-aprovado': doProtocolo('aprovada'),
  'protocolo-recusado': doProtocolo('recusada', 'Aqui aparece a explicação que a equipe escreve ao recusar.'),
  'protocolo-concluido': doProtocolo('concluida'),
  reposicao: (texto) => modeloEmailReposicao({ nome: 'Camisa de linho', opcao: 'Marfim · M', precoCents: 18900, slug: 'exemplo' }, texto),
};

/** Sem texto, `gerar` mostra o padrão da loja. */
export const MODELOS_DE_EMAIL = (Object.keys(EMAILS_EDITAVEIS) as ModeloDeEmail[]).map((chave) => ({
  chave,
  rotulo: EMAILS_EDITAVEIS[chave].rotulo,
  gerar: GERADORES[chave],
}));
