// Atendimento, trocas, cancelamento pelo cliente e "comprar novamente".
// Funções sobre StoreState: quem chama (app/actions/*) valida a sessão e faz a escrita dentro de write().
// Todo registro do cliente é filtrado pelo dono (userId): um cliente nunca lê ou altera o pedido de outro.
import { MAX_QTY_PER_LINE, type CartLine } from '@/lib/domain/cart';
import { rotuloDaExpedicao } from '@/lib/domain/orders';
import {
  emUnidades,
  envioRepetido,
  faltaDevolver,
  faltaSaidaDaTroca,
  gerarProtocolo,
  opcaoPedida,
  opcoesDaPeca,
  protocoloAberto,
  PROXIMAS_SITUACOES,
  SITUACAO_PROTOCOLO,
  textoDaOpcaoPedida,
  textoDaVolta,
  tipoDoArquivo,
  TEMAS_ATENDIMENTO,
  TIPO_PROTOCOLO,
  validarMensagem,
  validarTroca,
  valorDaDevolucao,
  type AnexoInput,
  type MensagemInput,
  type TipoDeProtocolo,
  type TrocaInput,
} from '@/lib/domain/atendimento';
import { custosDoItem } from '@/lib/domain/finance';
import { formatBRL } from '@/lib/domain/money';
import { fotosDisponiveis } from '@/lib/integrations/packing-photos';
import { availableOf, consumeStock, restock } from '@/lib/domain/stock';
import type { AttachmentRef, Exchange, Order, OrderItem, StoreState, SupportMessage } from '@/lib/data/types';
import { registrarMovimento } from './admin-catalog';
import { prepararEmailDoProtocolo } from './emails-protocolo';
import { cancelarPedido, falha, ok, type Resultado } from './fulfillment';

const novoId = (prefixo: string) => `${prefixo}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
const sufixo = () => Math.random().toString(36).slice(2, 6).toUpperCase();

/** Pedido do próprio cliente ou null. Único ponto de acesso a pedidos vindos de ações do cliente. */
export function pedidoDoCliente(state: StoreState, userId: string, orderId: string): Order | null {
  return state.orders.find((o) => o.id === orderId && o.customerId === userId) ?? null;
}

/** Sem armazenamento privado ligado (produção), o arquivo é recusado com aviso: nunca se diz que ficou guardado. */
function semLugarParaAnexo(anexo: AnexoInput | undefined): Resultado | null {
  if (!anexo || fotosDisponiveis(process.env)) return null;
  const erro = 'O envio de arquivos ainda não está ligado. Envie sem o anexo.';
  return { ok: false, erro, erros: { attachment: erro } };
}

/** Guarda o arquivo já validado fora da mensagem e devolve a referência a ele. */
function guardarAnexo(state: StoreState, userId: string, anexo: AnexoInput | undefined, at: string): AttachmentRef | undefined {
  const type = anexo?.conteudo && tipoDoArquivo(anexo.conteudo);
  if (!anexo?.conteudo || !type) return undefined;
  const name = [...anexo.name.replace(/[\p{Cc}/\\]/gu, '')].slice(-120).join('');
  const fileId = crypto.randomUUID();
  (state.customerFiles ??= []).push({ id: fileId, userId, name, type, base64: Buffer.from(anexo.conteudo).toString('base64'), createdAt: at });
  return { name, sizeBytes: anexo.conteudo.length, fileId };
}

const ONDE_LER_A_RESPOSTA = 'A resposta da equipe aparece nesta página, em Suas mensagens.';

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
  const igual = state.messages.find(
    (m) => m.userId === userId && m.tema === value.tema && m.orderId === value.orderId && m.body === value.body && envioRepetido(m, value.attachment, now),
  );
  if (igual) return { ok: true, mensagem: `Esta mensagem já foi enviada. Protocolo ${igual.protocolo}. ${ONDE_LER_A_RESPOSTA}`, id: igual.id };
  const semLugar = semLugarParaAnexo(value.attachment);
  if (semLugar) return semLugar;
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
    attachment: guardarAnexo(state, userId, value.attachment, at),
    status: 'aberta',
    createdAt: at,
    updatedAt: at,
  };
  state.messages.push(msg);
  state.audit.push({ at, actor: `cliente:${userId}`, area: 'conta', text: `Mensagem de atendimento ${protocolo} (${value.tema}) registrada.` });
  return { ok: true, mensagem: `Mensagem enviada. Protocolo ${protocolo}. ${ONDE_LER_A_RESPOSTA}`, id: msg.id };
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
  state.audit.push({ at, actor, area: 'conta', text: `Resposta ao atendimento ${msg.protocolo ?? `sobre ${TEMAS_ATENDIMENTO[msg.tema].toLowerCase()}`}.` });
  if (msg.orderId) {
    const o = state.orders.find((x) => x.id === msg.orderId);
    if (o) {
      o.events.push({ at, actor, text: `Atendimento respondido (${msg.tema}).` });
      o.updatedAt = at;
    }
  }
  return ok('Resposta registrada.');
}

const ESPERE_A_RESPOSTA = 'Espere a resposta da equipe antes de enviar a peça.';

/** Pedido de troca ou devolução de parte do pedido, com protocolo. Só depois da entrega e só para o dono. */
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
  // Antes de conferir a quantidade: o primeiro envio já ocupou a unidade, e a pessoa leria um erro no lugar do protocolo.
  // Protocolo já encerrado pela equipe não conta: pedir de novo depois da recusa é um pedido novo.
  const igual = doPedido.find(
    (t) => protocoloAberto(t) && t.kind === input.kind && t.sku === input.sku && t.qty === input.qty && t.motivo === input.motivo.trim() && (input.kind !== 'troca' || t.wanted?.sku === input.quer) && envioRepetido(t, input.attachment, now),
  );
  if (igual) return { ok: true, mensagem: `Este pedido já foi registrado. Protocolo ${igual.protocolo}. ${ESPERE_A_RESPOSTA}`, id: igual.protocolo };
  const valida = validarTroca(o, input, doPedido);
  const { wanted, erro: erroDaOpcao } = opcaoPedida(opcoesDaPeca(state.products, o.items.find((i) => i.sku === input.sku)?.productId), input);
  if (!valida.ok || erroDaOpcao) {
    const erros = { ...(valida.ok ? {} : valida.erros), ...(erroDaOpcao ? { quer: erroDaOpcao } : {}) };
    return { ok: false, erro: Object.values(erros)[0], erros };
  }
  const kind = input.kind as TipoDeProtocolo;
  const refundCents = kind === 'devolucao' ? valorDaDevolucao(o, input.sku, input.qty, doPedido) : undefined;
  if (refundCents === 0) {
    const erro = 'O valor deste pedido já foi devolvido. Para outra necessidade, fale com o atendimento.';
    return { ok: false, erro, erros: { kind: erro } };
  }
  const semLugar = semLugarParaAnexo(input.attachment);
  if (semLugar) return semLugar;
  const at = now.toISOString();
  const protocolo = gerarProtocolo(kind === 'devolucao' ? 'DEV' : 'TRC', now, sufixo());
  const troca: Exchange = {
    id: novoId('trc'),
    protocolo,
    userId,
    orderId: o.id,
    sku: input.sku,
    qty: input.qty,
    motivo: input.motivo.trim(),
    kind,
    refundCents,
    attachment: guardarAnexo(state, userId, input.attachment, at),
    wanted,
    status: 'solicitada',
    createdAt: at,
    updatedAt: at,
  };
  state.exchanges.push(troca);
  const quer = textoDaOpcaoPedida(troca);
  o.events.push({ at, actor: `cliente:${userId}`, text: `${TIPO_PROTOCOLO[kind]} solicitada (${protocolo}): ${input.qty}× ${input.sku}.${quer ? ` Quer ${quer}.` : ''}` });
  o.updatedAt = at;
  state.audit.push({ at, actor: `cliente:${userId}`, area: 'pedidos', text: `Pedido #${o.number}: ${TIPO_PROTOCOLO[kind].toLowerCase()} ${protocolo} solicitada.` });
  return {
    ok: true,
    mensagem: `${TIPO_PROTOCOLO[kind]} solicitada. Protocolo ${protocolo}. ${ESPERE_A_RESPOSTA}`,
    id: protocolo,
  };
}

/** Confere quantas unidades voltaram. Devolve o item a repor, null quando nenhuma volta, ou o texto do erro. */
function pecaDaVolta(state: StoreState, o: Order, t: Exchange, voltaram: number): OrderItem | string | null {
  if (!Number.isInteger(voltaram) || voltaram < 0 || voltaram > t.qty) {
    return `Informe quantas unidades voltaram em condição de venda, de 0 a ${t.qty}.`;
  }
  if (voltaram === 0) return null;
  const item = o.items.find((i) => i.sku === t.sku);
  const cadastrada = state.products.some((p) => p.id === item?.productId && p.variants.some((v) => v.sku === t.sku));
  return item && cadastrada ? item : 'Esta peça saiu do cadastro e não pode voltar ao estoque. Informe 0 para concluir.';
}

/** Volta ao estoque com o mesmo registro dos ajustes manuais, para aparecer no histórico do produto. */
function reporNoEstoque(state: StoreState, o: Order, item: OrderItem, qty: number, motivo: string, actor: string, at: string): void {
  const estoque = () => state.products.flatMap((p) => p.variants).find((v) => v.sku === item.sku)!.stock;
  const antes = estoque();
  state.products = restock(state.products, [{ ...item, qty }]);
  registrarMovimento(state, { sku: item.sku, delta: qty, tipo: 'devolucao', motivo, ator: actor, pedidoId: o.id, criadoEm: at });
  state.audit.push({ at, actor, area: 'estoque', text: `${item.sku}: devolução +${qty} (${antes} → ${estoque()}). Motivo: ${motivo}. Responsável: ${actor}.` });
}

/** A peça que vai para o cliente na troca: uma opção da mesma peça e quantas unidades. */
export interface SaidaDaTroca {
  sku: string;
  qty: number;
}

/** Uma saída conferida: quem recebe já pode baixar. */
interface SaidaConferida extends SaidaDaTroca {
  item: OrderItem;
  label: string;
}

/**
 * Confere a peça que sai, sem alterar nada. Sem escolha, vale a opção que o cliente pediu, ou a mesma, e a quantidade do protocolo. `voltaram` são as
 * unidades que a mesma operação repõe antes: elas também podem sair.
 */
function conferirSaida(state: StoreState, o: Order, t: Exchange, pedida: SaidaDaTroca | undefined, voltaram: number): SaidaConferida | { erros: Record<string, string> } {
  const { sku, qty } = pedida ?? { sku: t.wanted?.sku ?? t.sku, qty: t.qty };
  const item = o.items.find((i) => i.sku === t.sku);
  const opcao = opcoesDaPeca(state.products, item?.productId).find((x) => x.sku === sku);
  const erros: Record<string, string> = {};
  if (!item || !opcao) erros.saida = sku ? 'Esta opção não está no cadastro da peça. Escolha outra ou devolva o valor.' : 'Escolha a opção que vai para o cliente.';
  if (!Number.isInteger(qty) || qty < 1 || qty > t.qty) erros.saidaQty = `Informe quantas unidades vão para o cliente, de 1 a ${t.qty}.`;
  if (!item || !opcao || erros.saidaQty) return { erros };
  const v = state.products.flatMap((p) => p.variants).find((x) => x.sku === sku)!;
  const disponivel = availableOf({ ...v, stock: v.stock + (sku === t.sku ? voltaram : 0) });
  if (disponivel < qty) {
    const quanto = disponivel === 0 ? 'está esgotada' : disponivel === 1 ? 'só resta 1 unidade' : `só restam ${disponivel} unidades`;
    return { erros: { saida: `Não há estoque para enviar ${item.name}, ${opcao.rotulo}: ${quanto}. Escolha outra opção ou devolva o valor.` } };
  }
  return { sku, qty, item, label: opcao.rotulo };
}

/** Baixa do estoque a peça enviada e registra qual foi no protocolo e no histórico do pedido. */
function baixarDaTroca(state: StoreState, o: Order, t: Exchange, saida: SaidaConferida, actor: string, at: string): void {
  const { sku, qty, item, label } = saida;
  const estoque = () => state.products.flatMap((p) => p.variants).find((v) => v.sku === sku)!.stock;
  const antes = estoque();
  const motivo = `Troca ${t.protocolo}`;
  state.products = consumeStock(state.products, [{ productId: item.productId, variantId: sku, qty }], false);
  registrarMovimento(state, { sku, delta: -qty, tipo: 'saida', motivo, ator: actor, pedidoId: o.id, criadoEm: at });
  state.audit.push({ at, actor, area: 'estoque', text: `${sku}: saída -${qty} (${antes} → ${estoque()}). Motivo: ${motivo}. Responsável: ${actor}.` });
  t.sent = { sku, label, qty, by: actor, at };
  o.events.push({ at, actor, text: `${motivo}: a peça nova é ${item.name}, ${label}, ${emUnidades(qty)}.` });
}

/** Só o que voltou ao estoque devolve custo ao lucro; o que saiu na troca é custo de novo. Uma vez por protocolo. */
function registrarCusto(state: StoreState, o: Order, t: Exchange, at: string): void {
  const item = o.items.find((i) => i.sku === t.sku);
  const { costCents, unitExpenseCents } = item ? custosDoItem(item, state.products.find((p) => p.id === item.productId)) : { costCents: undefined, unitExpenseCents: 0 };
  if (costCents === undefined) return;
  const amountCents = ((t.restocked?.qty ?? 0) - (t.sent?.qty ?? 0)) * (costCents + unitExpenseCents);
  if (amountCents !== 0) (o.returnedCosts ??= []).push({ protocolo: t.protocolo, at, amountCents });
}

/** Troca concluída antes de a saída ser registrada: a mesma baixa, uma vez, no dia em que a gestão informa. */
export function registrarSaidaDaTroca(state: StoreState, id: string, pedida: SaidaDaTroca, actor: string, now: Date): Resultado {
  const t = state.exchanges.find((x) => x.id === id);
  const o = t && state.orders.find((x) => x.id === t.orderId);
  if (!t || !o) return falha('Protocolo não encontrado.');
  if (!faltaSaidaDaTroca(t)) return falha(t.sent ? 'A saída desta troca já está registrada.' : 'Só a troca concluída tem saída a registrar.');
  const saida = conferirSaida(state, o, t, pedida, 0);
  if ('erros' in saida) return { ok: false, erro: 'Revise o campo destacado.', erros: saida.erros };
  const at = now.toISOString();
  baixarDaTroca(state, o, t, saida, actor, at);
  registrarCusto(state, o, t, at);
  t.updatedAt = at;
  o.updatedAt = at;
  return ok('Saída registrada. O estoque já está atualizado.');
}

/** Sem a peça para enviar, a troca aberta segue como devolução do valor. O dinheiro é registrado em Ações, no pedido. */
export function virarDevolucao(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const t = state.exchanges.find((x) => x.id === id);
  const o = t && state.orders.find((x) => x.id === t.orderId);
  if (!t || !o) return falha('Protocolo não encontrado.');
  if (!protocoloAberto(t)) return falha('Este protocolo já foi encerrado.');
  if (t.kind === 'devolucao') return falha('Este protocolo já é uma devolução.');
  const refundCents = valorDaDevolucao(o, t.sku, t.qty, state.exchanges.filter((x) => x.orderId === o.id));
  if (refundCents === 0) return falha('O valor deste pedido já foi devolvido: não há o que devolver nesta troca.');
  const at = now.toISOString();
  Object.assign(t, { kind: 'devolucao', refundCents, updatedAt: at });
  (t.updates ??= []).push({ at, by: actor, status: t.status, text: 'A troca passou a ser devolução do valor.' });
  o.events.push({ at, actor, text: `Troca ${t.protocolo}: passou a ser devolução do valor.` });
  o.updatedAt = at;
  state.audit.push({ at, actor, area: 'pedidos', text: `Pedido #${o.number}: troca ${t.protocolo} passou a ser devolução do valor.` });
  return ok(`Agora é uma devolução de ${formatBRL(refundCents)}. Registre o valor em Ações, no pedido #${o.number}, e depois conclua.`);
}

/** A gestão muda a situação do protocolo, responde ao cliente, ou faz as duas coisas de uma vez. */
export function atualizarProtocolo(
  state: StoreState,
  id: string,
  input: { status: string; texto: string; voltaram?: number; saida?: SaidaDaTroca },
  actor: string,
  now: Date,
): Resultado {
  const t = state.exchanges.find((x) => x.id === id);
  const o = t && state.orders.find((x) => x.id === t.orderId);
  if (!t || !o) return falha('Protocolo não encontrado.');
  const proximas = PROXIMAS_SITUACOES[t.status];
  if (proximas.length === 0) return falha('Este protocolo já foi encerrado.');
  const status = [t.status, ...proximas].find((x) => x === input.status);
  if (!status) return falha(`O protocolo está em "${SITUACAO_PROTOCOLO[t.status]}" e não pode ir para essa situação.`);
  const texto = input.texto.trim();
  if (texto.length > 1000) return falha('A resposta tem no máximo 1000 caracteres.');
  if (status === t.status && texto.length < 3) return falha('Mude a situação ou escreva uma resposta.');
  if (status === 'recusada' && texto.length < 3) return falha('Explique ao cliente por que o pedido foi recusado.');
  // O cliente não pode ler "concluída" sem que o valor prometido tenha sido registrado como devolvido.
  const falta = status === 'concluida' ? faltaDevolver(o, t, state.exchanges.filter((x) => x.orderId === o.id)) : 0;
  if (falta > 0) {
    const total = formatBRL(t.refundCents ?? 0);
    return falha(
      falta === t.refundCents
        ? `Antes de concluir, registre em Ações, no pedido #${o.number}, a devolução de ${total}.`
        : `Ainda falta devolver ${formatBRL(falta)} dos ${total} desta devolução. Registre em Ações, no pedido #${o.number}, antes de concluir.`,
    );
  }
  const voltaram = input.voltaram ?? NaN;
  const volta = status === 'concluida' ? pecaDaVolta(state, o, t, voltaram) : null;
  const saida = status === 'concluida' && t.kind !== 'devolucao' ? conferirSaida(state, o, t, input.saida, volta && typeof volta !== 'string' ? voltaram : 0) : null;
  const erros = { ...(typeof volta === 'string' ? { voltaram: volta } : {}), ...(saida && 'erros' in saida ? saida.erros : {}) };
  if (typeof volta === 'string' || (saida && 'erros' in saida)) {
    return { ok: false, erro: Object.keys(erros).length > 1 ? 'Revise os campos destacados.' : 'Revise o campo destacado.', erros };
  }
  const at = now.toISOString();
  const nome = `${TIPO_PROTOCOLO[t.kind ?? 'troca']} ${t.protocolo}`;
  const oQueHouve = status === t.status ? 'resposta enviada' : SITUACAO_PROTOCOLO[status].toLowerCase();
  (t.updates ??= []).push({ at, by: actor, status, text: texto || undefined });
  const anterior = t.status;
  t.status = status;
  t.updatedAt = at;
  if (status === 'concluida') {
    t.restocked = { qty: voltaram, by: actor, at };
    if (volta) reporNoEstoque(state, o, volta, voltaram, `${nome}: peça em condição de venda`, actor, at);
    if (saida) baixarDaTroca(state, o, t, saida, actor, at);
    registrarCusto(state, o, t, at);
    o.events.push({ at, actor, soGestao: true, text: `${nome}: ${textoDaVolta(voltaram, t.qty)}.` });
  }
  o.events.push({ at, actor, text: `${nome}: ${oQueHouve}.` });
  o.updatedAt = at;
  state.audit.push({ at, actor, area: 'pedidos', text: `Pedido #${o.number}: ${nome}, ${oQueHouve}.` });
  if (status !== anterior) prepararEmailDoProtocolo(state, o, t, texto, at);
  return ok('Protocolo atualizado. O cliente já vê a mudança na conta.');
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
        detalhe: `O preço mudou de ${formatBRL(item.unitPriceCents)} para ${formatBRL(produto.priceCents)}.`,
      });
    }
    const disponivel = availableOf(variante);
    const qty = Math.min(item.qty, disponivel, MAX_QTY_PER_LINE);
    if (disponivel === 0) {
      avisos.push({ sku: item.sku, nome, motivo: 'esgotado', detalhe: 'Sem unidades disponíveis agora.' });
      continue;
    }
    if (qty < item.qty) {
      const restam = disponivel === 1 ? 'Resta 1 unidade' : `Restam ${disponivel} unidades`;
      avisos.push({ sku: item.sku, nome, motivo: 'parcial', detalhe: `${restam} das ${item.qty} do pedido.` });
    }
    linhas.push({ productId: produto.id, variantId: variante.sku, qty });
  }
  return { linhas, avisos };
}
