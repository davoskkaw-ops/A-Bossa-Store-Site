// Atendimento, trocas, cancelamento pelo cliente e "comprar novamente".
// Funções sobre StoreState: quem chama (app/actions/*) valida a sessão e faz a escrita dentro de write().
// Todo registro do cliente é filtrado pelo dono (userId): um cliente nunca lê ou altera o pedido de outro.
import { MAX_QTY_PER_LINE, type CartLine } from '@/lib/domain/cart';
import { rotuloDaExpedicao } from '@/lib/domain/orders';
import { gerarProtocolo, validarMensagem, validarTroca, type MensagemInput, type TrocaInput } from '@/lib/domain/atendimento';
import { availableOf } from '@/lib/domain/stock';
import type { Exchange, Order, StoreState, SupportMessage } from '@/lib/data/types';
import { cancelarPedido, falha, ok, type Resultado } from './fulfillment';

const novoId = (prefixo: string) => `${prefixo}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
const sufixo = () => Math.random().toString(36).slice(2, 6).toUpperCase();

/** Pedido do próprio cliente ou null. Único ponto de acesso a pedidos vindos de ações do cliente. */
export function pedidoDoCliente(state: StoreState, userId: string, orderId: string): Order | null {
  return state.orders.find((o) => o.id === orderId && o.customerId === userId) ?? null;
}

export function registrarMensagem(
  state: StoreState,
  userId: string,
  input: MensagemInput,
  now: Date,
): Resultado {
  const valida = validarMensagem(input);
  if (!valida.ok) return { ok: false, erro: Object.values(valida.erros)[0], erros: valida.erros };
  const cliente = state.users.find((u) => u.id === userId);
  if (!cliente) return falha('Conta não encontrada.');
  const { value } = valida;
  if (value.orderId && !pedidoDoCliente(state, userId, value.orderId)) {
    return falha('Este pedido não está na sua conta.');
  }
  const at = now.toISOString();
  const protocolo = gerarProtocolo('ATE', now, sufixo());
  const msg: SupportMessage = {
    id: novoId('msg'),
    protocolo,
    userId,
    customerName: cliente.name,
    tema: value.tema,
    orderId: value.orderId,
    body: value.body,
    attachment: value.attachment ? { name: value.attachment.name, sizeBytes: value.attachment.sizeBytes } : undefined,
    status: 'aberta',
    createdAt: at,
    updatedAt: at,
  };
  state.messages.push(msg);
  state.audit.push({ at, actor: `cliente:${userId}`, area: 'conta', text: `Mensagem de atendimento ${protocolo} (${value.tema}) registrada.` });
  return { ok: true, mensagem: `Mensagem enviada. Protocolo ${protocolo}. A resposta da equipe aparece nesta página, em Suas mensagens.`, id: msg.id };
}

/** Resposta da equipe. Fica no histórico do cliente e no pedido vinculado. */
export function responderMensagem(state: StoreState, id: string, texto: string, actor: string, now: Date): Resultado {
  const msg = state.messages.find((m) => m.id === id);
  if (!msg) return falha('Mensagem não encontrada.');
  const t = texto.trim();
  if (t.length < 3) return falha('Escreva a resposta com pelo menos 3 caracteres.');
  if (t.length > 1000) return falha('A resposta tem no máximo 1000 caracteres.');
  const at = now.toISOString();
  msg.status = 'respondida';
  msg.reply = { by: actor, text: t, at };
  msg.updatedAt = at;
  state.audit.push({ at, actor, area: 'conta', text: `Resposta ao atendimento ${id}.` });
  if (msg.orderId) {
    const o = state.orders.find((x) => x.id === msg.orderId);
    if (o) {
      o.events.push({ at, actor, text: `Atendimento respondido (${msg.tema}).` });
      o.updatedAt = at;
    }
  }
  return ok('Resposta registrada.');
}

/** Pedido de troca de parte de um item, com protocolo. Só depois da entrega e só para o dono do pedido. */
export function solicitarTroca(
  state: StoreState,
  userId: string,
  orderId: string,
  input: TrocaInput,
  now: Date,
): Resultado {
  const o = pedidoDoCliente(state, userId, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const doPedido = state.exchanges.filter((t) => t.orderId === o.id);
  const valida = validarTroca(o, input, doPedido);
  if (!valida.ok) return { ok: false, erro: Object.values(valida.erros)[0], erros: valida.erros };
  const at = now.toISOString();
  const protocolo = gerarProtocolo('TRC', now, sufixo());
  const troca: Exchange = {
    id: novoId('trc'),
    protocolo,
    userId,
    orderId: o.id,
    sku: input.sku,
    qty: input.qty,
    motivo: input.motivo.trim(),
    attachment: input.attachment ? { name: input.attachment.name, sizeBytes: input.attachment.sizeBytes } : undefined,
    status: 'solicitada',
    createdAt: at,
    updatedAt: at,
  };
  state.exchanges.push(troca);
  o.events.push({ at, actor: `cliente:${userId}`, text: `Troca solicitada (${protocolo}): ${input.qty}× ${input.sku}.` });
  o.updatedAt = at;
  state.audit.push({ at, actor: `cliente:${userId}`, area: 'pedidos', text: `Pedido #${o.number}: troca ${protocolo} solicitada.` });
  return { ok: true, mensagem: `Troca solicitada. Protocolo ${protocolo}.`, id: protocolo };
}

/**
 * Cancelamento pelo cliente: só para pedido não pago (aguardando pagamento) e ainda em "a separar".
 * Pedido pago exige estorno pelo provedor de pagamento, ainda não ligado nesta prévia.
 */
export function cancelarPeloCliente(state: StoreState, userId: string, orderId: string, motivo: string, now: Date): Resultado {
  const o = pedidoDoCliente(state, userId, orderId);
  if (!o) return falha('Pedido não encontrado.');
  if (o.payment.status === 'aprovado') {
    return falha('Pedido pago: o cancelamento depende do estorno pelo pagamento, que ainda não está ligado. Fale com o atendimento.');
  }
  if (o.fulfillment !== 'a_separar') {
    return falha(`Não é possível cancelar: o pedido está ${rotuloDaExpedicao(o.fulfillment, !!o.pickup).toLowerCase()}. Fale com o atendimento.`);
  }
  return cancelarPedido(state, o.id, motivo, `cliente:${userId}`, now);
}

export interface AvisoCompra {
  sku: string;
  nome: string;
  motivo: 'indisponivel' | 'esgotado' | 'parcial' | 'preco_alterado';
  detalhe: string;
}

export interface PlanoCompraNovamente {
  linhas: CartLine[];
  avisos: AvisoCompra[];
}

/**
 * "Comprar novamente": usa estoque e preço atuais, nunca os do pedido antigo.
 * Itens sem estoque ou sem produto publicado ficam de fora e aparecem em avisos.
 */
export function planejarCompraNovamente(state: StoreState, order: Pick<Order, 'items'>): PlanoCompraNovamente {
  const linhas: CartLine[] = [];
  const avisos: AvisoCompra[] = [];
  for (const item of order.items) {
    const produto = state.products.find((p) => p.id === item.productId && p.status === 'publicado');
    const variante = produto?.variants.find((v) => v.sku === item.variantId);
    const nome = produto ? produto.name : item.name;
    if (!produto || !variante) {
      avisos.push({ sku: item.sku, nome, motivo: 'indisponivel', detalhe: 'Peça fora de venda.' });
      continue;
    }
    if (produto.priceCents !== item.unitPriceCents) {
      avisos.push({
        sku: item.sku,
        nome,
        motivo: 'preco_alterado',
        detalhe: `Preço atual diferente do pedido anterior (${item.unitPriceCents} → ${produto.priceCents} centavos).`,
      });
    }
    const disponivel = availableOf(variante);
    const qty = Math.min(item.qty, disponivel, MAX_QTY_PER_LINE);
    if (disponivel === 0) {
      avisos.push({ sku: item.sku, nome, motivo: 'esgotado', detalhe: 'Sem unidades disponíveis agora.' });
      continue;
    }
    if (qty < item.qty) {
      avisos.push({ sku: item.sku, nome, motivo: 'parcial', detalhe: `Restam ${disponivel} unidade(s) de ${item.qty}.` });
    }
    linhas.push({ productId: produto.id, variantId: variante.sku, qty });
  }
  return { linhas, avisos };
}
