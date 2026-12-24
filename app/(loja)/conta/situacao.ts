// Situação do pedido na linguagem de quem compra: pagamento e entrega são estados distintos (guia, páginas 14 e 15).
// Funções puras: nada aqui declara o pagamento aprovado antes da confirmação que veio do servidor.
import type { OrderView } from '@/components/store/data';
import { fraseDoRecebimento } from '@/lib/domain/recebimento';

export type Tom = 'ok' | 'alerta' | 'erro' | 'neutro';

export interface SituacaoDoPedido {
  pagamento: { texto: string; tom: Tom };
  entrega: { texto: string; tom: Tom };
  /** Estado em destaque ao lado do número: o que mais importa agora. */
  destaque: { texto: string; tom: Tom };
  /** Etapas concluídas de "Confirmado, Em preparação, Em transporte, Entregue". Ausente = pedido encerrado. */
  etapas?: number;
  /** Nome das etapas: as da entrega ou as da retirada. */
  nomes: readonly string[];
  /** Pix ou cartão ainda por concluir, dentro do prazo. */
  aguardaPagamento: boolean;
}

const ETAPAS = ['Confirmado', 'Em preparação', 'Em transporte', 'Entregue'] as const;

const ETAPAS_DA_RETIRADA = ['Confirmado', 'Em preparação', 'Disponível para retirada', 'Retirado'] as const;

const ENTREGA: Record<OrderView['fulfillment'], { texto: string; tom: Tom; etapas?: number }> = {
  a_separar: { texto: 'Confirmado', tom: 'ok', etapas: 1 },
  em_separacao: { texto: 'Em preparação', tom: 'ok', etapas: 2 },
  embalado: { texto: 'Em preparação', tom: 'ok', etapas: 2 },
  enviado: { texto: 'Em transporte', tom: 'ok', etapas: 3 },
  entregue: { texto: 'Entregue', tom: 'ok', etapas: 4 },
  cancelado: { texto: 'Cancelado', tom: 'neutro' },
};

/** Só muda o que a pessoa lê nos dois últimos passos; os demais são os mesmos da entrega. */
const RETIRADA: typeof ENTREGA = {
  ...ENTREGA,
  enviado: { texto: 'Disponível para retirada', tom: 'ok', etapas: 3 },
  entregue: { texto: 'Retirado', tom: 'ok', etapas: 4 },
};

/** Onde está o pedido já pago, em uma frase. */
export function andamentoDoPago({ fulfillment, retirada, emConciliacao }: Pick<OrderView, 'fulfillment' | 'retirada' | 'emConciliacao'>): string {
  switch (fulfillment) {
    case 'a_separar':
      if (emConciliacao) return 'Antes da separação, a loja está conferindo o pedido. O andamento aparece aqui e em Meus pedidos.';
      return 'Agora ele segue para a separação, e o andamento aparece aqui e em Meus pedidos.';
    case 'em_separacao':
      return 'O pedido está em separação, e o andamento aparece aqui e em Meus pedidos.';
    case 'embalado':
      return `O pedido já foi separado e embalado. O próximo passo é ${retirada ? 'ficar disponível para retirada' : 'o envio'}.`;
    case 'enviado':
      return retirada ? 'O pedido já está disponível para retirada.' : 'O pedido já foi enviado.';
    case 'entregue':
      return retirada ? 'O pedido já foi retirado.' : 'O pedido já foi entregue.';
    case 'cancelado':
      return 'O pedido foi encerrado.';
  }
}

/** Pedido cancelado antes de pagar: só diz que não há cobrança depois que o provedor confirma o encerramento. */
export function fraseDoCancelado({ cobrancaAberta, paymentMethod }: Pick<OrderView, 'cobrancaAberta' | 'paymentMethod'>): string {
  if (!cobrancaAberta) return 'Este pedido foi encerrado sem cobrança.';
  return `Nada foi cobrado até agora, mas a cobrança ainda não foi encerrada. ${
    paymentMethod === 'pix' ? 'Não pague o código Pix deste pedido.' : 'Se ela aparecer no cartão, fale com a loja.'
  }`;
}

const ENCERRADO: Partial<Record<OrderView['paymentStatus'], { texto: string; tom: Tom }>> = {
  recusado: { texto: 'Recusado', tom: 'erro' },
  expirado: { texto: 'Prazo encerrado', tom: 'neutro' },
  estornado: { texto: 'Estornado', tom: 'neutro' },
};

type PedidoLido = Pick<OrderView, 'paymentStatus' | 'paymentMethod' | 'pixExpiresAt' | 'fulfillment' | 'retirada' | 'recebidoDiferente'>;

export function situacaoDoPedido(o: PedidoLido, agora: Date): SituacaoDoPedido {
  return { ...lerSituacao(o, agora), nomes: o.retirada ? ETAPAS_DA_RETIRADA : ETAPAS };
}

function lerSituacao(o: PedidoLido, agora: Date): Omit<SituacaoDoPedido, 'nomes'> {
  const entrega = (o.retirada ? RETIRADA : ENTREGA)[o.fulfillment];
  const vencido =
    o.paymentStatus === 'pendente' && !!o.pixExpiresAt && new Date(o.pixExpiresAt).getTime() < agora.getTime();

  if (o.recebidoDiferente) {
    // Entrou dinheiro: nem "aguardando", nem "não cobrado", até a loja decidir.
    return {
      pagamento: { texto: 'Em conferência', tom: 'alerta' },
      entrega: { texto: 'Começa após a conferência', tom: 'neutro' },
      destaque: { texto: 'Pagamento em conferência', tom: 'alerta' },
      etapas: 0,
      aguardaPagamento: false,
    };
  }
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
      entrega: saiu ? { texto: entrega.texto, tom: 'neutro' } : { texto: o.retirada ? 'Sem retirada' : 'Sem envio', tom: 'neutro' },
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
  o: Pick<OrderView, 'paymentMethod' | 'pixExpiresAt' | 'recebidoDiferente'>,
  situacao: SituacaoDoPedido,
): string {
  if (o.recebidoDiferente) return fraseDoRecebimento(o.recebidoDiferente.recebidoCents, o.recebidoDiferente.totalCents);
  if (!situacao.aguardaPagamento) {
    return `Pagamento por ${o.paymentMethod === 'pix' ? 'Pix' : 'cartão'}: ${situacao.pagamento.texto.toLowerCase()}`;
  }
  if (o.paymentMethod === 'cartao') return 'Pagamento: aguardando a resposta do cartão';
  return o.pixExpiresAt
    ? `Pagamento: aguardando o Pix até ${PRAZO.format(new Date(o.pixExpiresAt)).replace(', ', ' às ')}`
    : 'Pagamento: aguardando o Pix';
}

/** Histórico do pedido para o cliente: a regra vive em lib/domain, e a vitrine inteira usa a mesma. */
export { eventosParaCliente } from '@/lib/domain/historico-cliente';
