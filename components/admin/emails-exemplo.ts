// Prévias dos e-mails da loja com um pedido inventado: nenhum dado de cliente entra aqui.
import type { Order } from '@/lib/data/types';
import type { ModeloEmail } from '@/lib/services/email-moldura';
import { modeloEmailPedido } from '@/lib/services/emails-pedido';
import { modeloEmailCodigo } from '@/lib/services/verificacao-email';

const PEDIDO: Order = {
  id: 'exemplo',
  number: 1234,
  customerId: 'exemplo',
  customerName: 'Nome do cliente',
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

export const MODELOS_DE_EMAIL: { chave: string; rotulo: string; gerar: () => ModeloEmail }[] = [
  { chave: 'cadastro', rotulo: 'Código do cadastro', gerar: () => modeloEmailCodigo('482619') },
  { chave: 'recuperacao', rotulo: 'Nova senha', gerar: () => modeloEmailCodigo('482619', 'recuperacao') },
  { chave: 'recebido', rotulo: 'Pedido recebido', gerar: () => modeloEmailPedido(PEDIDO, 'pedido_recebido') },
  { chave: 'pagamento', rotulo: 'Pagamento confirmado', gerar: () => modeloEmailPedido(PEDIDO, 'pagamento_confirmado') },
  { chave: 'envio', rotulo: 'Envio', gerar: () => modeloEmailPedido(PEDIDO, 'envio') },
  { chave: 'retirada', rotulo: 'Disponível para retirada', gerar: () => modeloEmailPedido(RETIRADA, 'envio') },
  { chave: 'entrega', rotulo: 'Entrega', gerar: () => modeloEmailPedido(PEDIDO, 'entrega') },
  { chave: 'devolucao', rotulo: 'Devolução', gerar: () => modeloEmailPedido(PEDIDO, 'devolucao', { devolucao: PEDIDO.refunds![0] }) },
];
