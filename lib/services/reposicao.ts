// Aviso de reposição (guia, página 9; prompt, seção 10): quem encontra uma opção esgotada deixa o e-mail e autoriza
// o aviso. Aqui só se guarda o pedido: a loja ainda não tem serviço de e-mail e nada é enviado.
import type { StoreState } from '@/lib/data/types';
import { TEXTO_AUTORIZACAO_REPOSICAO } from '@/lib/domain/reposicao';
import { availableOf } from '@/lib/domain/stock';
import { isValidEmail, normalizeEmail } from '@/lib/domain/validation';

/** Tamanho máximo de um endereço de e-mail. */
const EMAIL_MAX = 254;

export interface PedidoDeAviso {
  productId: string;
  sku: string;
  email: string;
  autorizado: boolean;
  userId?: string;
}

export type RespostaDeAviso =
  | { ok: true; email: string }
  | { ok: false; campo: 'opcao' | 'email' | 'autorizacao'; erro: string };

/** Guarda o pedido. O mesmo e-mail não repete a mesma variação: o segundo pedido confirma o que já existe. */
export function pedirAvisoReposicao(state: StoreState, pedido: PedidoDeAviso, now: Date): RespostaDeAviso {
  const produto = state.products.find((p) => p.id === pedido.productId && p.status === 'publicado');
  const variante = produto?.variants.find((v) => v.sku === pedido.sku);
  if (!produto || !variante) return { ok: false, campo: 'opcao', erro: 'Esta opção não está mais na loja.' };
  if (availableOf(variante) > 0) {
    return { ok: false, campo: 'opcao', erro: 'Esta opção voltou ao estoque. Atualize a página para comprar.' };
  }
  const email = normalizeEmail(pedido.email);
  if (!isValidEmail(email) || email.length > EMAIL_MAX) {
    return { ok: false, campo: 'email', erro: 'Informe um e-mail válido, como nome@exemplo.com.' };
  }
  if (!pedido.autorizado) {
    return { ok: false, campo: 'autorizacao', erro: 'Marque a autorização para receber o aviso.' };
  }
  const pedidos = (state.restockRequests ??= []);
  if (!pedidos.some((r) => r.variantId === variante.sku && r.email === email)) {
    pedidos.push({
      id: `rep-${Math.random().toString(36).slice(2, 8)}${now.getTime().toString(36).slice(-4)}`,
      productId: produto.id,
      variantId: variante.sku,
      email,
      authorization: TEXTO_AUTORIZACAO_REPOSICAO,
      userId: pedido.userId,
      createdAt: now.toISOString(),
    });
  }
  return { ok: true, email };
}

/** Variações da peça que este e-mail já pediu. */
export function avisosPedidosPor(state: StoreState, email: string, productId: string): string[] {
  const alvo = normalizeEmail(email);
  return (state.restockRequests ?? []).filter((r) => r.email === alvo && r.productId === productId).map((r) => r.variantId);
}
