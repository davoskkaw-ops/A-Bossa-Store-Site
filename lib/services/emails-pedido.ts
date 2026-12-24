// E-mails sobre o pedido: recebido, pagamento confirmado, envio, entrega e devolução. A composição é a do e-mail do
// código (email-moldura.ts), com o dado principal sobre linho e as peças abaixo.
// Nenhum e-mail sai da loja: cada evento deixa uma mensagem pronta na caixa de saída, que a gestão vê em Configurações.
import { BRAND } from '@/lib/config/brand';
import type { Order, OrderEmail, OrderItem, Package, Refund, StoreState } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import { totalDevolvido } from '@/lib/domain/reembolso';
import { EMAIL_CAFE, EMAIL_CELULA, EMAIL_SANS, EMAIL_SERIFA, escaparHtml, montarEmail, type ModeloEmail } from './email-moldura';

export const SITUACAO_DO_EMAIL: Record<OrderEmail['status'], string> = {
  nao_enviada: 'Não enviada: serviço de e-mail não configurado',
};

/** O que muda dentro do mesmo tipo de mensagem: o volume postado ou a devolução registrada. */
export interface DetalheDoEmail {
  volume?: Package;
  devolucao?: Refund;
}

interface Conteudo {
  assunto: string;
  titulo: string;
  frase: string;
  /** Dado principal, sobre linho. Código de rastreio fica selecionável de uma vez. */
  destaque: { rotulo: string; valor: string; codigo?: boolean };
  itens: OrderItem[];
  linhas: [string, string][];
  /** Frase abaixo das peças. */
  nota?: string;
  /** Texto escrito pela loja, com as quebras de linha dela. */
  instrucoes?: string;
}

function valoresDaCompra(o: Order): [string, string][] {
  const linhas: [string, string][] = [['Subtotal', formatBRL(o.subtotalCents)]];
  if (o.discountCents > 0) linhas.push(['Desconto', `-${formatBRL(o.discountCents)}`]);
  linhas.push([o.pickup ? 'Retirada' : 'Frete', o.shippingCents > 0 ? formatBRL(o.shippingCents) : 'Grátis'], ['Total', formatBRL(o.totalCents)]);
  return linhas;
}

function conteudoDe(o: Order, kind: OrderEmail['kind'], detalhe: DetalheDoEmail): Conteudo {
  const pedido = `#${o.number}`;
  switch (kind) {
    case 'pedido_recebido':
      return {
        assunto: `Recebemos o pedido ${pedido}`,
        titulo: 'Recebemos seu pedido',
        frase: 'Assim que o pagamento for confirmado, vamos separar suas peças.',
        destaque: { rotulo: 'Número do pedido', valor: pedido },
        itens: o.items,
        linhas: valoresDaCompra(o),
      };
    case 'pagamento_confirmado':
      return {
        assunto: `Pagamento do pedido ${pedido} confirmado`,
        titulo: 'Pagamento confirmado',
        frase: o.reconciliationNeeded
          ? `Recebemos o pagamento do pedido ${pedido}. A equipe está conferindo o pedido antes da separação.`
          : `Recebemos o pagamento do pedido ${pedido}. Agora vamos separar suas peças.`,
        destaque: { rotulo: o.payment.method === 'pix' ? 'Valor pago por Pix' : 'Valor pago no cartão', valor: formatBRL(o.totalCents) },
        itens: o.items,
        linhas: valoresDaCompra(o),
      };
    case 'envio': {
      if (o.pickup) {
        return {
          assunto: `Pedido ${pedido} disponível para retirada`,
          titulo: 'Pronto para retirada',
          frase: 'Suas peças estão separadas e esperando por você.',
          destaque: { rotulo: 'Número do pedido', valor: pedido },
          itens: o.items,
          linhas: [],
          instrucoes: o.pickup.instructions,
        };
      }
      const { volume } = detalhe;
      const total = o.packages?.length ?? 0;
      return {
        assunto: volume ? `Volume ${volume.numero} de ${total} do pedido ${pedido} enviado` : `Pedido ${pedido} enviado`,
        titulo: volume ? 'Parte do seu pedido foi enviada' : 'Seu pedido foi enviado',
        frase: volume
          ? `O pedido ${pedido} vai em ${total} volumes. Este é o volume ${volume.numero}.`
          : `As peças do pedido ${pedido} estão a caminho.`,
        destaque: { rotulo: 'Código de rastreio', valor: (volume ? volume.trackingCode : o.trackingCode) ?? '', codigo: true },
        itens: volume ? o.items.filter((i) => volume.skus.includes(i.sku)) : o.items,
        linhas: [['Entrega', o.shippingLabel], ['Endereço', `${o.address.street}, ${o.address.number}, ${o.address.city}/${o.address.uf}`]],
      };
    }
    case 'entrega':
      return {
        assunto: o.pickup ? `Pedido ${pedido} retirado` : `Pedido ${pedido} entregue`,
        titulo: o.pickup ? 'Seu pedido foi retirado' : 'Seu pedido foi entregue',
        frase: 'Esperamos que você goste de cada peça.',
        destaque: { rotulo: 'Número do pedido', valor: pedido },
        itens: o.items,
        linhas: [],
        nota: 'Se precisar trocar ou devolver uma peça, abra o pedido na sua conta.',
      };
    case 'devolucao': {
      const devolvido = totalDevolvido(o);
      const linhas: [string, string][] = [['Total do pedido', formatBRL(o.totalCents)]];
      if (devolvido !== detalhe.devolucao?.amountCents) linhas.push(['Devolvido até agora', formatBRL(devolvido)]);
      return {
        assunto: `Devolução de valor do pedido ${pedido}`,
        titulo: 'Devolução registrada',
        frase: `Registramos a devolução de um valor do pedido ${pedido}, pela mesma forma de pagamento da compra.`,
        destaque: { rotulo: 'Valor devolvido', valor: formatBRL(detalhe.devolucao?.amountCents ?? devolvido) },
        itens: [],
        linhas,
        nota: 'A data em que o valor aparece depende do banco ou da operadora do cartão.',
      };
    }
  }
}

const ESTILOS_AMPLOS = `  .rotulo { font-size: 19px !important; padding-top: 26px !important; }
  .destaque { font-size: 72px !important; padding-bottom: 30px !important; }
  .rastreio { font-size: 40px !important; }
  .peca { font-size: 26px !important; }
  .linha, .detalhe { font-size: 19px !important; }
`;

const LINHA = `background-color:#f8f4eb;color:${EMAIL_CAFE};font-family:${EMAIL_SANS};font-size:15px;line-height:1.45;`;
const TRACO = 'border-top:1px solid #d5c9ba;';

/** Mensagem pronta de um evento do pedido, em HTML e em texto simples. */
export function modeloEmailPedido(o: Order, kind: OrderEmail['kind'], detalhe: DetalheDoEmail = {}): ModeloEmail {
  const c = conteudoDe(o, kind, detalhe);
  const link = `${BRAND.siteUrl}/conta/pedidos/${encodeURIComponent(o.id)}`;
  const peca = (i: OrderItem) => ({
    nome: i.name,
    apoio: [i.optionsLabel, i.qty === 1 ? '1 unidade' : `${i.qty} unidades`].filter(Boolean).join(' · '),
    valor: formatBRL(i.unitPriceCents * i.qty),
  });

  const itens = c.itens
    .map(peca)
    .map(
      (i) => `<tr><td align="left" style="${LINHA}${TRACO}padding:14px 12px 14px 0;"><span class="peca" style="display:block;font-family:${EMAIL_SERIFA};font-size:20px;line-height:1.2;">${escaparHtml(i.nome)}</span><span class="detalhe" style="font-size:14px;">${escaparHtml(i.apoio)}</span></td><td class="linha" align="right" valign="top" style="${LINHA}${TRACO}padding:16px 0 14px;white-space:nowrap;">${i.valor}</td></tr>\n`,
    )
    .join('');
  const linhas = c.linhas
    .map(
      ([rotulo, valor], i) => `<tr><td class="linha" align="left" valign="top" style="${LINHA}${i === 0 ? TRACO : ''}padding:${i === 0 ? 14 : 4}px 12px 4px 0;">${escaparHtml(rotulo)}</td><td class="linha" align="right" valign="top" style="${LINHA}${i === 0 ? TRACO : ''}padding:${i === 0 ? 14 : 4}px 0 4px;">${rotulo === 'Total' ? `<strong style="font-weight:500;">${escaparHtml(valor)}</strong>` : escaparHtml(valor)}</td></tr>\n`,
    )
    .join('');
  const frase = (classe: string, texto: string) =>
    `<tr><td class="${classe}" style="${EMAIL_CELULA}padding:22px 0 0;font-family:${EMAIL_SANS};font-size:15px;line-height:1.5;">${escaparHtml(texto).replace(/\n/g, '<br>')}</td></tr>\n`;

  // Tabelas separadas: um endereço longo não estreita a coluna das peças.
  const tabela = (filas: string) =>
    filas ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">\n${filas}</table>\n` : '';

  const corpo = `<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="rotulo" align="center" bgcolor="#efe7d9" style="padding:16px 8px 0;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SANS};font-size:15px;line-height:1.4;">${c.destaque.rotulo}</td></tr>
<tr><td class="destaque${c.destaque.codigo ? ' rastreio' : ''}" align="center" bgcolor="#efe7d9" style="padding:6px 8px 20px;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SERIFA};font-size:${c.destaque.codigo ? 26 : 46}px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.15;letter-spacing:${c.destaque.codigo ? '0.04em' : '0'};word-break:break-all;-webkit-user-select:all;user-select:all;">${escaparHtml(c.destaque.valor)}</td></tr></table>
</td></tr>
${c.instrucoes ? frase('nota', c.instrucoes) : ''}${
    itens || linhas
      ? `<tr><td style="padding:26px 0 0;background-color:#f8f4eb;">
${tabela(itens)}${tabela(linhas)}</td></tr>
`
      : ''
  }${c.nota ? frase('nota', c.nota) : ''}<tr><td class="linha" align="center" style="${EMAIL_CELULA}padding:26px 0 0;font-family:${EMAIL_SANS};font-size:16px;line-height:1.5;"><a href="${link}" style="display:inline-block;padding:13px 28px;border-radius:2px;background-color:${EMAIL_CAFE};color:#f8f4eb;text-decoration:none;">Ver o pedido</a></td></tr>
`;

  return montarEmail({
    assunto: c.assunto,
    previa: c.frase,
    titulo: c.titulo,
    frase: c.frase,
    corpo,
    estilosAmplos: ESTILOS_AMPLOS,
    texto: [
      c.frase,
      '',
      `${c.destaque.rotulo}: ${c.destaque.valor}`,
      ...(c.instrucoes ? ['', c.instrucoes] : []),
      ...(c.itens.length ? ['', ...c.itens.map(peca).map((i) => `${i.nome}, ${i.apoio}: ${i.valor}`)] : []),
      ...(c.linhas.length ? ['', ...c.linhas.map(([rotulo, valor]) => `${rotulo}: ${valor}`)] : []),
      ...(c.nota ? ['', c.nota] : []),
      '',
      `Ver o pedido: ${link}`,
    ],
  });
}

/** Deixa a mensagem do evento na caixa de saída, uma vez só. Dentro da mesma escrita que registrou o evento. */
export function prepararEmail(state: StoreState, order: Order, kind: OrderEmail['kind'], now: Date, detalhe: DetalheDoEmail = {}): void {
  const id = [kind, order.id, detalhe.volume?.id ?? detalhe.devolucao?.id].filter(Boolean).join(':');
  const caixa = (state.orderEmails ??= []);
  const cliente = state.users.find((u) => u.id === order.customerId);
  if (!cliente || caixa.some((m) => m.id === id)) return;
  const { assunto, html, texto } = modeloEmailPedido(order, kind, detalhe);
  caixa.push({ id, kind, orderId: order.id, to: cliente.email, subject: assunto, html, text: texto, status: 'nao_enviada', createdAt: now.toISOString() });
}

/** Uma mensagem para cada devolução de dinheiro ainda sem mensagem, venha ela da gestão ou do provedor. */
export function prepararEmailsDeDevolucao(state: StoreState, order: Order, now: Date): void {
  for (const devolucao of order.refunds ?? []) prepararEmail(state, order, 'devolucao', now, { devolucao });
}
