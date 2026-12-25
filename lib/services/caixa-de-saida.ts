// Mensagens preparadas de toda a loja (pedidos, trocas e avisos de reposição), da mais recente à mais antiga, em páginas.
import type { OrderEmail, StoreState } from '@/lib/data/types';
import { paginar, type Pagina } from '@/lib/domain/paginacao';

/** Mensagens e alterações por página nas telas de Textos e de E-mails. */
export const POR_PAGINA = 10;

export interface MensagemPreparada extends Pick<OrderEmail, 'id' | 'to' | 'subject' | 'html' | 'text' | 'status' | 'createdAt'> {
  /** De onde a mensagem veio. */
  origem: { href: string; rotulo: string };
}

export type LinhaDaCaixa = Omit<MensagemPreparada, 'html' | 'text'>;

function todas(state: StoreState): MensagemPreparada[] {
  const numero = new Map(state.orders.map((o) => [o.id, o.number]));
  const peca = new Map(state.products.map((p) => [p.id, p.name]));
  return [
    ...(state.orderEmails ?? []).map((m) => ({ ...m, origem: { href: `/admin/pedidos/${m.orderId}`, rotulo: `pedido #${numero.get(m.orderId)}` } })),
    ...(state.restockEmails ?? []).map((m) => ({ ...m, id: m.requestId, origem: { href: `/admin/produtos/${m.productId}`, rotulo: `aviso de reposição de ${peca.get(m.productId) ?? 'uma peça'}` } })),
  ]
    .reverse()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Uma página da lista, sem o corpo das mensagens, e a mensagem aberta. Sem página pedida, mostra a que contém a aberta. */
export function caixaDeSaida(state: StoreState, { mensagem, pagina }: { mensagem?: string; pagina?: number }): { lista: Pagina<LinhaDaCaixa>; aberta?: MensagemPreparada } {
  const caixa = todas(state);
  const posicao = mensagem ? caixa.findIndex((m) => m.id === mensagem) : -1;
  const lista = paginar(caixa, pagina ?? Math.floor(Math.max(0, posicao) / POR_PAGINA) + 1, POR_PAGINA);
  return {
    lista: { ...lista, itens: lista.itens.map(({ id, to, subject, status, createdAt, origem }) => ({ id, to, subject, status, createdAt, origem })) },
    aberta: caixa[posicao],
  };
}
