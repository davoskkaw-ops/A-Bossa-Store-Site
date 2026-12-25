// Atendimento do cliente (C-14, C-16) e trocas (C-02, C-12, P-11). Funções puras, sem escrita.
import type { CustomerFile, Exchange, FulfillmentStatus, Order, Product, SupportMessage } from '@/lib/data/types';
import { restanteADevolver, totalDevolvido } from './reembolso';
import { availableOf } from './stock';

export const TEMAS_ATENDIMENTO: Record<SupportMessage['tema'], string> = {
  pedido: 'Pedido',
  entrega: 'Entrega',
  troca: 'Troca ou devolução',
  pagamento: 'Pagamento',
  outro: 'Outro',
};

export const ANEXO_LIMITE_BYTES = 5 * 1024 * 1024;
const ANEXO_EXTENSOES = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

export interface AnexoInput {
  name: string;
  sizeBytes: number;
  /** Bytes do arquivo (no navegador, bastam os primeiros). Ausente quando ele passou do limite e nem foi lido. */
  conteudo?: Uint8Array;
}

/** Tipo pelos primeiros bytes. A extensão é escolha de quem envia e não prova nada. */
export function tipoDoArquivo(bytes: Uint8Array): CustomerFile['type'] | null {
  const texto = (de: number, ate: number) => String.fromCharCode(...bytes.slice(de, ate));
  if (texto(0, 5) === '%PDF-') return 'application/pdf';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (texto(1, 4) === 'PNG' && bytes[0] === 0x89) return 'image/png';
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** "340 KB" ou "4,5 MB". */
export function tamanhoEmTexto(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1).replace('.', ',')} MB`;
}

/**
 * Campo de arquivo que veio sem arquivo. O navegador manda o campo mesmo vazio, com nome vazio e zero bytes, e o servidor
 * recebe esse nome como o texto "undefined". Arquivo vazio COM nome é outro caso: a pessoa escolheu um arquivo sem conteúdo.
 */
export function campoDeArquivoVazio(nome: string, bytes: number): boolean {
  return bytes === 0 && (nome === '' || nome === 'undefined');
}

/** Anexo opcional: até 5 MB, somente PDF ou imagem. Retorna a mensagem de erro ou null. Vale no navegador e no servidor. */
export function validarAnexo(anexo: AnexoInput | undefined | null): string | null {
  if (!anexo) return null;
  const ext = anexo.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ANEXO_EXTENSOES.includes(ext)) return 'O anexo precisa ser PDF ou imagem (JPG, PNG ou WEBP).';
  if (anexo.sizeBytes <= 0) return 'Este arquivo está vazio. Escolha outro.';
  if (anexo.sizeBytes > ANEXO_LIMITE_BYTES) {
    return `Este arquivo passa do limite de 5 MB (tem ${tamanhoEmTexto(anexo.sizeBytes)}). Escolha um menor.`;
  }
  if (anexo.conteudo && !tipoDoArquivo(anexo.conteudo)) return 'Não reconhecemos este arquivo como PDF ou imagem. Escolha outro.';
  return null;
}

const REPETIDO_MS = 10_000;

/** Registro igual feito segundos antes, com o mesmo arquivo ou sem nenhum: é o mesmo envio (clique duplo, conexão ruim). */
export function envioRepetido(anterior: { createdAt: string; attachment?: { sizeBytes: number } }, anexo: AnexoInput | undefined, now: Date): boolean {
  const passou = now.getTime() - Date.parse(anterior.createdAt);
  return passou >= 0 && passou < REPETIDO_MS && anterior.attachment?.sizeBytes === anexo?.sizeBytes;
}

export interface MensagemInput {
  tema: string;
  orderId?: string;
  body: string;
  attachment?: AnexoInput;
}

export type MensagemValida = {
  tema: SupportMessage['tema'];
  orderId?: string;
  body: string;
  attachment?: AnexoInput;
};

/** Valida a mensagem do cliente. O pedido precisa ser do próprio cliente (checado por quem chama). */
export function validarMensagem(input: MensagemInput): { ok: true; value: MensagemValida } | { ok: false; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const tema = input.tema as SupportMessage['tema'];
  if (!(tema in TEMAS_ATENDIMENTO)) erros.tema = 'Escolha um assunto.';
  const body = input.body.trim();
  if (body.length < 10) erros.body = 'Descreva o assunto com pelo menos 10 caracteres.';
  else if (body.length > 1000) erros.body = 'A mensagem tem no máximo 1000 caracteres.';
  const anexoErro = validarAnexo(input.attachment);
  if (anexoErro) erros.attachment = anexoErro;
  if (Object.keys(erros).length) return { ok: false, erros };
  return {
    ok: true,
    value: {
      tema,
      orderId: input.orderId?.trim() || undefined,
      body,
      attachment: input.attachment,
    },
  };
}

/** Protocolo legível: prefixo, data civil AAMMDD e sufixo de 4 caracteres (informado por quem chama). */
export function gerarProtocolo(prefixo: 'TRC' | 'DEV' | 'ATE', now: Date, sufixo: string): string {
  const aa = `${now.getUTCFullYear()}`.slice(2);
  const mm = `${now.getUTCMonth() + 1}`.padStart(2, '0');
  const dd = `${now.getUTCDate()}`.padStart(2, '0');
  return `${prefixo}-${aa}${mm}${dd}-${sufixo.toUpperCase().replace(/[^A-Z0-9]/g, '').padEnd(4, '0').slice(0, 4)}`;
}

export type TipoDeProtocolo = NonNullable<Exchange['kind']>;

export const TIPO_PROTOCOLO: Record<TipoDeProtocolo, string> = { troca: 'Troca', devolucao: 'Devolução' };

export const SITUACAO_PROTOCOLO: Record<Exchange['status'], string> = {
  solicitada: 'Solicitada',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  concluida: 'Concluída',
};

/** Para onde a gestão pode levar cada protocolo. Recusada e concluída encerram. */
export const PROXIMAS_SITUACOES: Record<Exchange['status'], Exchange['status'][]> = {
  solicitada: ['em_analise', 'aprovada', 'recusada'],
  em_analise: ['aprovada', 'recusada'],
  aprovada: ['concluida', 'recusada'],
  recusada: [],
  concluida: [],
};

export const protocoloAberto = (t: Pick<Exchange, 'status'>) => PROXIMAS_SITUACOES[t.status].length > 0;

/** Situações em que a troca ou a devolução pode ser pedida: depois da entrega. */
export const SITUACOES_TROCA: FulfillmentStatus[] = ['entregue'];

export interface TrocaInput {
  kind: string;
  sku: string;
  qty: number;
  motivo: string;
  attachment?: AnexoInput;
  /** Na troca, o código da opção que o cliente quer. Vazio = não escolheu. Ausente = quem pediu não perguntou. */
  quer?: string;
}

/** Quantidade comprada de um SKU menos a que já está em protocolo de troca ou devolução (recusadas não contam). */
export function quantidadeTrocavel(order: Pick<Order, 'items'>, sku: string, trocas: Exchange[]): number {
  const comprada = order.items.filter((i) => i.sku === sku).reduce((acc, i) => acc + i.qty, 0);
  const emTroca = trocas
    .filter((t) => t.sku === sku && t.status !== 'recusada')
    .reduce((acc, t) => acc + t.qty, 0);
  return Math.max(0, comprada - emTroca);
}

/**
 * Valor de uma devolução: o preço pago pelas peças, com a parte delas no desconto do pedido. O frete fica de fora: quem
 * decide sobre ele é a equipe. Conta pelo acumulado, para várias devoluções somarem o mesmo que uma só, e nunca passa do
 * que ainda falta devolver no pedido.
 */
export function valorDaDevolucao(
  order: Pick<Order, 'items' | 'subtotalCents' | 'discountCents' | 'totalCents' | 'refunds' | 'payment'>,
  sku: string,
  qty: number,
  protocolos: Exchange[],
): number {
  const item = order.items.find((i) => i.sku === sku);
  if (!item || order.subtotalCents <= 0) return 0;
  const pago = Math.max(0, order.subtotalCents - order.discountCents);
  const ate = (unidades: number) => Math.round((pago * item.unitPriceCents * unidades) / order.subtotalCents);
  const devolucoes = protocolos.filter((t) => t.kind === 'devolucao' && t.status !== 'recusada');
  const antes = devolucoes.filter((t) => t.sku === sku).reduce((soma, t) => soma + t.qty, 0);
  const pedidoEmAberto = devolucoes.reduce((soma, t) => soma + (t.refundCents ?? 0), 0) - totalDevolvido(order);
  return Math.max(0, Math.min(ate(antes + qty) - ate(antes), restanteADevolver(order) - Math.max(0, pedidoEmAberto)));
}

/**
 * Quanto ainda falta devolver ao cliente para esta devolução poder ser concluída. Vale o dinheiro registrado no pedido
 * depois da abertura do protocolo, e o mesmo dinheiro não conta para duas devoluções: para cada devolução já concluída,
 * a soma prometida dali em diante tem de caber no que foi devolvido dali em diante.
 */
export function faltaDevolver(order: Pick<Order, 'refunds'>, protocolo: Exchange, protocolosDoPedido: Exchange[]): number {
  if (protocolo.kind !== 'devolucao') return 0;
  const prometido = protocolo.refundCents ?? 0;
  const contam = [protocolo, ...protocolosDoPedido.filter((t) => t.id !== protocolo.id && t.kind === 'devolucao' && t.status === 'concluida')];
  const faltas = contam
    .filter((t) => t.createdAt <= protocolo.createdAt)
    .map(({ createdAt: desde }) => {
      const promessas = contam.filter((t) => t.createdAt >= desde).reduce((soma, t) => soma + (t.refundCents ?? 0), 0);
      const devolvido = (order.refunds ?? []).filter((r) => r.at >= desde).reduce((soma, r) => soma + r.amountCents, 0);
      return promessas - devolvido;
    });
  return Math.min(prometido, Math.max(0, ...faltas));
}

export interface OpcaoDaPeca {
  sku: string;
  /** Cor, tamanho ou volume. */
  rotulo: string;
  disponivel: number;
}

/** As opções da peça trocada, com o que há para enviar. Peça que saiu do cadastro não tem nenhuma. */
export function opcoesDaPeca(products: readonly Product[], productId: string | undefined): OpcaoDaPeca[] {
  const peca = products.find((p) => p.id === productId);
  return (peca?.variants ?? []).map((v) => ({
    sku: v.sku,
    rotulo: [v.color, v.size, v.volume].filter(Boolean).join(' · ') || 'Opção única',
    disponivel: availableOf(v),
  }));
}

/** Confere a opção que o cliente pediu na troca. A mesma opção sempre vale: a peça veio com defeito, e a equipe vê se há outra. */
export function opcaoPedida(opcoes: OpcaoDaPeca[], input: Pick<TrocaInput, 'kind' | 'sku' | 'qty' | 'quer'>): { wanted?: Exchange['wanted']; erro?: string } {
  if (input.kind !== 'troca' || input.quer === undefined) return {};
  const x = opcoes.find((o) => o.sku === input.quer);
  if (input.quer === input.sku) return { wanted: { sku: input.sku, label: x?.rotulo ?? '' } };
  if (!x) return { erro: 'Escolha a opção que você quer receber.' };
  if (x.disponivel < input.qty) {
    return { erro: x.disponivel === 0 ? 'Esta opção está esgotada. Escolha outra.' : `Desta opção, ${x.disponivel === 1 ? 'resta 1 unidade' : `restam ${x.disponivel} unidades`}. Escolha outra ou diminua a quantidade.` };
  }
  return { wanted: { sku: x.sku, label: x.rotulo } };
}

export const MESMA_OPCAO = 'A mesma opção (peça com defeito)';

/** O que o cliente pediu na troca, para a gestão e para ele. Null quando ele não disse ou a troca virou devolução do valor. */
export function textoDaOpcaoPedida(t: Pick<Exchange, 'kind' | 'sku' | 'wanted'>): string | null {
  if (!t.wanted || t.kind === 'devolucao') return null;
  return t.wanted.sku === t.sku ? MESMA_OPCAO.charAt(0).toLowerCase() + MESMA_OPCAO.slice(1) : t.wanted.label;
}

/** Troca concluída sem dizer qual peça foi: o estoque ainda conta uma unidade que já não está na loja. */
export function faltaSaidaDaTroca(t: Pick<Exchange, 'kind' | 'status' | 'sent'>): boolean {
  return t.kind !== 'devolucao' && t.status === 'concluida' && !t.sent;
}

export const emUnidades = (qty: number) => (qty === 1 ? '1 unidade' : `${qty} unidades`);

/** "1 de 2 unidades voltou ao estoque", igual no histórico e na tela do protocolo. */
export function textoDaVolta(voltaram: number, total: number): string {
  const unidades = total === 1 ? 'unidade' : 'unidades';
  if (voltaram === 0) return total === 1 ? 'a unidade não voltou ao estoque' : `nenhuma das ${total} unidades voltou ao estoque`;
  return `${voltaram} de ${total} ${unidades} ${voltaram === 1 ? 'voltou' : 'voltaram'} ao estoque`;
}

/** Valida um pedido de troca ou devolução de parte do pedido. Não altera nada. */
export function validarTroca(
  order: Pick<Order, 'items' | 'fulfillment'>,
  input: TrocaInput,
  trocasDoPedido: Exchange[],
): { ok: true } | { ok: false; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  if (!SITUACOES_TROCA.includes(order.fulfillment)) erros.pedido = 'A troca e a devolução ficam disponíveis depois da entrega do pedido.';
  if (!(input.kind in TIPO_PROTOCOLO)) erros.kind = 'Escolha entre trocar e devolver.';
  if (!order.items.some((i) => i.sku === input.sku)) erros.sku = 'Esta peça não faz parte do pedido.';
  const max = quantidadeTrocavel(order, input.sku, trocasDoPedido);
  if (!Number.isInteger(input.qty) || input.qty < 1) erros.qty = 'Informe uma quantidade válida.';
  else if (input.qty > max) erros.qty = max > 0 ? `Você pode incluir até ${max} ${max === 1 ? 'unidade' : 'unidades'} desta peça.` : 'Esta peça já está em um protocolo.';
  const motivo = input.motivo.trim();
  if (motivo.length < 3) erros.motivo = 'Informe o motivo com pelo menos 3 caracteres.';
  else if (motivo.length > 300) erros.motivo = 'O motivo tem no máximo 300 caracteres.';
  const anexoErro = validarAnexo(input.attachment);
  if (anexoErro) erros.attachment = anexoErro;
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true };
}
