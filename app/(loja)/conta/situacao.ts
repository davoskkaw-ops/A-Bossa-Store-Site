// Situação do pedido na linguagem de quem compra: pagamento e entrega são estados distintos (guia, páginas 14 e 15).
// Funções puras: nada aqui declara o pagamento aprovado antes da confirmação que veio do servidor.
import type { OrderView } from '@/components/store/data';

export type Tom = 'ok' | 'alerta' | 'erro' | 'neutro';

export interface SituacaoDoPedido {
  pagamento: { texto: string; tom: Tom };
  entrega: { texto: string; tom: Tom };
  /** Estado em destaque ao lado do número: o que mais importa agora. */
  destaque: { texto: string; tom: Tom };
  /** Etapas concluídas de "Confirmado, Em preparação, Em transporte, Entregue". Ausente = pedido encerrado. */
  etapas?: number;
  /** Pix ou cartão ainda por concluir, dentro do prazo. */
  aguardaPagamento: boolean;
}

export const ETAPAS = ['Confirmado', 'Em preparação', 'Em transporte', 'Entregue'] as const;

const ENTREGA: Record<OrderView['fulfillment'], { texto: string; tom: Tom; etapas?: number }> = {
  a_separar: { texto: 'Confirmado', tom: 'ok', etapas: 1 },
  em_separacao: { texto: 'Em preparação', tom: 'ok', etapas: 2 },
  embalado: { texto: 'Em preparação', tom: 'ok', etapas: 2 },
  enviado: { texto: 'Em transporte', tom: 'ok', etapas: 3 },
  entregue: { texto: 'Entregue', tom: 'ok', etapas: 4 },
  cancelado: { texto: 'Cancelado', tom: 'neutro' },
};

const ENCERRADO: Partial<Record<OrderView['paymentStatus'], { texto: string; tom: Tom }>> = {
  recusado: { texto: 'Recusado', tom: 'erro' },
  expirado: { texto: 'Prazo encerrado', tom: 'neutro' },
  estornado: { texto: 'Estornado', tom: 'neutro' },
};

export function situacaoDoPedido(
  o: Pick<OrderView, 'paymentStatus' | 'paymentMethod' | 'pixExpiresAt' | 'fulfillment'>,
  agora: Date,
): SituacaoDoPedido {
  const entrega = ENTREGA[o.fulfillment];
  const vencido =
    o.paymentStatus === 'pendente' && !!o.pixExpiresAt && new Date(o.pixExpiresAt).getTime() < agora.getTime();

  if (o.fulfillment === 'cancelado') {
    // Cancelado antes de pagar também fica com o pagamento "expirado" no servidor: para o cliente, nada foi cobrado.
    const pago = o.paymentStatus === 'aprovado';
    const semCobranca = o.paymentStatus === 'expirado' || o.paymentStatus === 'pendente';
    return {
      pagamento: pago ? { texto: 'Aprovado', tom: 'ok' } : (semCobranca ? undefined : ENCERRADO[o.paymentStatus]) ?? { texto: 'Não cobrado', tom: 'neutro' },
      entrega: { texto: 'Cancelada', tom: 'neutro' },
      destaque: { texto: 'Cancelado', tom: 'neutro' },
      aguardaPagamento: false,
    };
  }
  const encerrado = vencido ? ENCERRADO.expirado : ENCERRADO[o.paymentStatus];
  if (encerrado) {
    // Estorno pode chegar depois do envio: a entrega continua dizendo onde a peça está.
    const saiu = o.fulfillment === 'enviado' || o.fulfillment === 'entregue';
    return {
      pagamento: encerrado,
      entrega: saiu ? { texto: entrega.texto, tom: 'neutro' } : { texto: 'Sem envio', tom: 'neutro' },
      destaque: { texto: o.paymentStatus === 'recusado' ? 'Pagamento recusado' : o.paymentStatus === 'estornado' ? 'Pagamento estornado' : 'Encerrado sem pagamento', tom: encerrado.tom },
      etapas: saiu ? entrega.etapas : undefined,
      aguardaPagamento: false,
    };
  }
  if (o.paymentStatus === 'pendente') {
    return {
      pagamento: { texto: 'Aguardando', tom: 'alerta' },
      entrega: { texto: 'Começa após o pagamento', tom: 'neutro' },
      destaque: { texto: 'Aguardando pagamento', tom: 'alerta' },
      etapas: 0,
      aguardaPagamento: true,
    };
  }
  return {
    pagamento: { texto: 'Aprovado', tom: 'ok' },
    entrega: { texto: entrega.texto, tom: entrega.tom },
    destaque: { texto: entrega.texto, tom: entrega.tom },
    etapas: entrega.etapas,
    aguardaPagamento: false,
  };
}

/** Situação de um pedido de troca, em palavras. */
export const SITUACAO_TROCA: Record<string, string> = {
  solicitada: 'Solicitada',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  concluida: 'Concluída',
};

/** Recorte da mesma peça e da mesma cor, para as fotos que não funcionam soltas sobre a superfície do pedido. */
const RECORTE: Record<string, string> = {
  '/fotos/camisa-de-linho/repouso': '/fotos/camisa-de-linho/recorte',
  '/fotos/camisa-de-linho/areia': '/fotos/camisa-de-linho/recorte-areia',
  '/fotos/blazer-de-linho/cadeira': '/fotos/blazer-de-linho/recorte',
  '/fotos/relogio-aco/pedra': '/fotos/relogio-aco/recorte',
  '/fotos/perfume-marfim-floral/pedra': '/fotos/perfume-marfim-floral/recorte',
};

export function fotoSolta(src: string | undefined): string | undefined {
  return src ? (RECORTE[src] ?? src) : undefined;
}

const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric' });

export function formatarDia(iso: string): string {
  return DIA.format(new Date(iso));
}

const PRAZO = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Situação do pagamento em uma linha, com o meio e o prazo quando ainda falta pagar. */
export function linhaDoPagamento(
  o: Pick<OrderView, 'paymentMethod' | 'pixExpiresAt'>,
  situacao: SituacaoDoPedido,
): string {
  if (!situacao.aguardaPagamento) {
    return `Pagamento por ${o.paymentMethod === 'pix' ? 'Pix' : 'cartão'}: ${situacao.pagamento.texto.toLowerCase()}`;
  }
  if (o.paymentMethod === 'cartao') return 'Pagamento: aguardando a resposta do cartão';
  return o.pixExpiresAt
    ? `Pagamento: aguardando o Pix até ${PRAZO.format(new Date(o.pixExpiresAt)).replace(', ', ' às ')}`
    : 'Pagamento: aguardando o Pix';
}

/** Anotações da equipe que não dizem nada a quem comprou (conferência, fotos, códigos internos, conciliação). */
const EVENTO_INTERNO =
  /conferência salva|foto registrada|código de rastreio registrado|expedição liberada|separação reaberta|conciliação resolvida: liberado|pedido dividido/i;

/** Histórico do pedido para o cliente: só os marcos da compra, com a peça pelo nome e a frase iniciada em maiúscula. */
export function eventosParaCliente(
  eventos: OrderView['events'],
  nomes: Readonly<Record<string, string>>,
): OrderView['events'] {
  return eventos
    .filter((e) => !EVENTO_INTERNO.test(e.text))
    .map((e) => {
      let texto = e.text.replace(/^marcado como /i, 'Pedido ').replace(/^conciliação resolvida com estorno\..*$/i, 'Pagamento estornado.');
      for (const [sku, nome] of Object.entries(nomes)) texto = texto.replaceAll(sku, nome);
      return { at: e.at, text: texto.charAt(0).toUpperCase() + texto.slice(1) };
    });
}
