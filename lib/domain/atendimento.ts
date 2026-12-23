// Atendimento do cliente (C-14, C-16) e trocas (C-02, C-12, P-11). Funções puras, sem escrita.
import type { Exchange, FulfillmentStatus, Order, SupportMessage } from '@/lib/data/types';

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
}

/** Anexo opcional: até 5 MB, somente PDF ou imagem. Retorna a mensagem de erro ou null. */
export function validarAnexo(anexo: AnexoInput | undefined | null): string | null {
  if (!anexo) return null;
  const ext = anexo.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ANEXO_EXTENSOES.includes(ext)) return 'Anexo deve ser PDF ou imagem (JPG, PNG ou WEBP).';
  if (anexo.sizeBytes <= 0) return 'Anexo vazio.';
  if (anexo.sizeBytes > ANEXO_LIMITE_BYTES) return 'Anexo com mais de 5 MB.';
  return null;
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
export function gerarProtocolo(prefixo: 'TRC' | 'ATE', now: Date, sufixo: string): string {
  const aa = `${now.getUTCFullYear()}`.slice(2);
  const mm = `${now.getUTCMonth() + 1}`.padStart(2, '0');
  const dd = `${now.getUTCDate()}`.padStart(2, '0');
  return `${prefixo}-${aa}${mm}${dd}-${sufixo.toUpperCase().replace(/[^A-Z0-9]/g, '').padEnd(4, '0').slice(0, 4)}`;
}

/** Situações em que a troca pode ser pedida: depois da entrega. */
export const SITUACOES_TROCA: FulfillmentStatus[] = ['entregue'];

export interface TrocaInput {
  sku: string;
  qty: number;
  motivo: string;
  attachment?: AnexoInput;
}

/** Quantidade já comprada de um SKU menos o que já está em troca aberta (recusadas não contam). */
export function quantidadeTrocavel(order: Pick<Order, 'items'>, sku: string, trocas: Exchange[]): number {
  const comprada = order.items.filter((i) => i.sku === sku).reduce((acc, i) => acc + i.qty, 0);
  const emTroca = trocas
    .filter((t) => t.sku === sku && t.status !== 'recusada')
    .reduce((acc, t) => acc + t.qty, 0);
  return Math.max(0, comprada - emTroca);
}

/** Valida um pedido de troca parcial. Não altera nada. */
export function validarTroca(
  order: Pick<Order, 'items' | 'fulfillment'>,
  input: TrocaInput,
  trocasDoPedido: Exchange[],
): { ok: true } | { ok: false; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  if (!SITUACOES_TROCA.includes(order.fulfillment)) erros.pedido = 'A troca fica disponível depois da entrega do pedido.';
  if (!order.items.some((i) => i.sku === input.sku)) erros.sku = 'Este item não faz parte do pedido.';
  const max = quantidadeTrocavel(order, input.sku, trocasDoPedido);
  if (!Number.isInteger(input.qty) || input.qty < 1) erros.qty = 'Informe uma quantidade válida.';
  else if (input.qty > max) erros.qty = max > 0 ? `Você pode trocar até ${max} unidade(s) deste item.` : 'Este item já está em troca.';
  const motivo = input.motivo.trim();
  if (motivo.length < 3) erros.motivo = 'Informe o motivo com pelo menos 3 caracteres.';
  else if (motivo.length > 300) erros.motivo = 'O motivo tem no máximo 300 caracteres.';
  const anexoErro = validarAnexo(input.attachment);
  if (anexoErro) erros.attachment = anexoErro;
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true };
}
