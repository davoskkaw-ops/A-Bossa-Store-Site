// E-mails sobre o pedido: recebido, pagamento confirmado, envio, entrega e devolução. A composição é a do e-mail do
// código (email-moldura.ts), com o dado principal sobre linho e as peças abaixo.
// Nenhum e-mail sai da loja: cada evento deixa uma mensagem pronta na caixa de saída, que a gestão vê em Configurações.
import { BRAND } from '@/lib/config/brand';
import type { ModeloDeEmail, Order, OrderEmail, OrderItem, Package, Refund, StoreState, TextoDeEmail } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import { itensDoVolume } from '@/lib/domain/packing';
import { valorPago } from '@/lib/domain/recebimento';
import { totalDevolvido } from '@/lib/domain/reembolso';
import { EMAILS_EDITAVEIS, entreChaves, preencher, textosDeEmail, type TextosDeEmail } from '@/lib/domain/textos-email';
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
  /** De onde vêm assunto, saudação, abertura e fechamento: do modelo editável, publicado ou padrão. */
  modelo: ModeloDeEmail;
  /** Casos em que a frase depende do pedido e não é editável: volume, retirada feita e pagamento em conferência. */
  automatico?: Partial<Pick<TextoDeEmail, 'assunto' | 'saudacao' | 'abertura'>>;
  /** Entrega da própria loja: valem no lugar do texto padrão e de cada campo escrito que cite o código de rastreio. */
  semCodigo?: TextoDeEmail;
  /** Dado principal, sobre linho. Código de rastreio fica selecionável de uma vez. */
  destaque: { rotulo: string; valor: string; codigo?: boolean };
  itens: OrderItem[];
  linhas: [string, string][];
  /** Texto escrito pela loja, com as quebras de linha dela. */
  instrucoes?: string;
}

const SAIU_PARA_ENTREGA: TextoDeEmail = {
  assunto: 'Pedido {numero_do_pedido} saiu para entrega',
  saudacao: 'Seu pedido saiu para entrega',
  abertura: 'As peças do pedido {numero_do_pedido} estão a caminho.',
  fechamento: '',
};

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
      return { modelo: 'recebido', destaque: { rotulo: 'Número do pedido', valor: pedido }, itens: o.items, linhas: valoresDaCompra(o) };
    case 'pagamento_confirmado':
      return {
        modelo: 'pagamento',
        automatico: o.reconciliationNeeded
          ? { abertura: `Recebemos o pagamento do pedido ${pedido}. A equipe está conferindo o pedido antes da separação.` }
          : undefined,
        destaque: { rotulo: o.payment.method === 'pix' ? 'Valor pago por Pix' : 'Valor pago no cartão', valor: formatBRL(valorPago(o)) },
        itens: o.items,
        linhas: valoresDaCompra(o),
      };
    case 'envio': {
      if (o.pickup) {
        return { modelo: 'retirada', destaque: { rotulo: 'Número do pedido', valor: pedido }, itens: o.items, linhas: [], instrucoes: o.pickup.instructions };
      }
      const { volume } = detalhe;
      const total = o.packages?.length ?? 0;
      const codigo = volume ? volume.trackingCode : o.trackingCode;
      return {
        modelo: 'envio',
        semCodigo: codigo ? undefined : SAIU_PARA_ENTREGA,
        automatico: volume
          ? {
              assunto: `Volume ${volume.numero} de ${total} do pedido ${pedido} ${codigo ? 'enviado' : 'saiu para entrega'}`,
              saudacao: codigo ? 'Parte do seu pedido foi enviada' : 'Parte do seu pedido saiu para entrega',
              abertura: `O pedido ${pedido} vai em ${total} volumes. Este é o volume ${volume.numero}.`,
            }
          : undefined,
        destaque: codigo ? { rotulo: 'Código de rastreio', valor: codigo, codigo: true } : { rotulo: 'Número do pedido', valor: pedido },
        itens: volume ? itensDoVolume(o.items, volume) : o.items,
        linhas: [['Entrega', o.shippingLabel], ['Endereço', `${o.address.street}, ${o.address.number}, ${o.address.city}/${o.address.uf}`]],
      };
    }
    case 'entrega':
      return {
        modelo: 'entrega',
        automatico: o.pickup
          ? { assunto: `Pedido ${pedido} retirado`, saudacao: 'Seu pedido foi retirado', abertura: 'Esperamos que você goste de cada peça.' }
          : undefined,
        destaque: { rotulo: 'Número do pedido', valor: pedido },
        itens: o.items,
        linhas: [],
      };
    case 'devolucao': {
      const devolvido = totalDevolvido(o);
      const linhas: [string, string][] = [['Total do pedido', formatBRL(o.totalCents)]];
      if (devolvido !== detalhe.devolucao?.amountCents) linhas.push(['Devolvido até agora', formatBRL(devolvido)]);
      return { modelo: 'devolucao', destaque: { rotulo: 'Valor devolvido', valor: formatBRL(detalhe.devolucao?.amountCents ?? devolvido) }, itens: [], linhas };
    }
  }
}

/** Assunto, saudação, abertura e fechamento prontos: o modelo publicado ou padrão, com os marcadores preenchidos. */
function textoDe(o: Order, c: Conteudo, textos: TextosDeEmail): TextoDeEmail {
  const valores = {
    nome: o.customerName.trim().split(/\s+/)[0],
    numero_do_pedido: `#${o.number}`,
    total: formatBRL(o.totalCents),
    codigo_de_rastreio: c.destaque.codigo ? c.destaque.valor : undefined,
    valor_devolvido: c.modelo === 'devolucao' ? c.destaque.valor : undefined,
  };
  const { padrao } = EMAILS_EDITAVEIS[c.modelo];
  const t = textos[c.modelo] ?? padrao;
  const campo = (nome: keyof TextoDeEmail) => {
    const trocar = c.semCodigo && (t[nome] === padrao[nome] || t[nome].includes(entreChaves('codigo_de_rastreio')));
    return preencher(trocar ? c.semCodigo![nome] : t[nome], valores);
  };
  return {
    assunto: campo('assunto'),
    saudacao: campo('saudacao'),
    abertura: campo('abertura'),
    fechamento: campo('fechamento'),
    ...c.automatico,
  };
}

const ESTILOS_AMPLOS = `  .rotulo { font-size: 19px !important; padding-top: 26px !important; }
  .destaque { font-size: 72px !important; padding-bottom: 30px !important; }
  .rastreio { font-size: 40px !important; }
  .peca { font-size: 26px !important; }
  .linha, .detalhe { font-size: 19px !important; }
`;

const LINHA = `background-color:#f8f4eb;color:${EMAIL_CAFE};font-family:${EMAIL_SANS};font-size:15px;line-height:1.45;`;
const TRACO = 'border-top:1px solid #d5c9ba;';

export function fraseDoEmail(classe: string, texto: string): string {
  return `<tr><td class="${classe}" style="${EMAIL_CELULA}padding:22px 0 0;font-family:${EMAIL_SANS};font-size:15px;line-height:1.5;">${escaparHtml(texto).replace(/\n/g, '<br>')}</td></tr>\n`;
}

export function botaoDoEmail(href: string, rotulo: string): string {
  return `<tr><td class="linha" align="center" style="${EMAIL_CELULA}padding:26px 0 0;font-family:${EMAIL_SANS};font-size:16px;line-height:1.5;"><a href="${href}" style="display:inline-block;padding:13px 28px;border-radius:2px;background-color:${EMAIL_CAFE};color:#f8f4eb;text-decoration:none;">${rotulo}</a></td></tr>\n`;
}

/** Mensagem pronta de um evento do pedido, em HTML e em texto simples. */
export function modeloEmailPedido(o: Order, kind: OrderEmail['kind'], detalhe: DetalheDoEmail = {}, textos: TextosDeEmail = {}): ModeloEmail {
  const c = conteudoDe(o, kind, detalhe);
  const t = textoDe(o, c, textos);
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
  // Tabelas separadas: um endereço longo não estreita a coluna das peças.
  const tabela = (filas: string) =>
    filas ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">\n${filas}</table>\n` : '';

  const corpo = `<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="rotulo" align="center" bgcolor="#efe7d9" style="padding:16px 8px 0;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SANS};font-size:15px;line-height:1.4;">${c.destaque.rotulo}</td></tr>
<tr><td class="destaque${c.destaque.codigo ? ' rastreio' : ''}" align="center" bgcolor="#efe7d9" style="padding:6px 8px 20px;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SERIFA};font-size:${c.destaque.codigo ? 26 : 46}px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.15;letter-spacing:${c.destaque.codigo ? '0.04em' : '0'};word-break:break-all;-webkit-user-select:all;user-select:all;">${escaparHtml(c.destaque.valor)}</td></tr></table>
</td></tr>
${c.instrucoes ? fraseDoEmail('nota', c.instrucoes) : ''}${
    itens || linhas
      ? `<tr><td style="padding:26px 0 0;background-color:#f8f4eb;">
${tabela(itens)}${tabela(linhas)}</td></tr>
`
      : ''
  }${t.fechamento ? fraseDoEmail('nota', t.fechamento) : ''}${botaoDoEmail(link, 'Ver o pedido')}`;

  return montarEmail({
    assunto: t.assunto,
    previa: escaparHtml(t.abertura),
    titulo: escaparHtml(t.saudacao),
    frase: escaparHtml(t.abertura).replace(/\n/g, '<br>'),
    corpo,
    estilosAmplos: ESTILOS_AMPLOS,
    texto: [
      // O assunto já diz o mesmo que a saudação padrão; a escrita pela loja aparece também aqui.
      ...(t.saudacao === EMAILS_EDITAVEIS[c.modelo].padrao.saudacao || c.automatico?.saudacao ? [] : [t.saudacao, '']),
      t.abertura,
      '',
      `${c.destaque.rotulo}: ${c.destaque.valor}`,
      ...(c.instrucoes ? ['', c.instrucoes] : []),
      ...(c.itens.length ? ['', ...c.itens.map(peca).map((i) => `${i.nome}, ${i.apoio}: ${i.valor}`)] : []),
      ...(c.linhas.length ? ['', ...c.linhas.map(([rotulo, valor]) => `${rotulo}: ${valor}`)] : []),
      ...(t.fechamento ? ['', t.fechamento] : []),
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
  const { assunto, html, texto } = modeloEmailPedido(order, kind, detalhe, textosDeEmail(state));
  caixa.push({ id, kind, orderId: order.id, to: cliente.email, subject: assunto, html, text: texto, status: 'nao_enviada', createdAt: now.toISOString() });
}

/** Uma mensagem para cada devolução de dinheiro ainda sem mensagem, venha ela da gestão ou do provedor. */
export function prepararEmailsDeDevolucao(state: StoreState, order: Order, now: Date): void {
  for (const devolucao of order.refunds ?? []) prepararEmail(state, order, 'devolucao', now, { devolucao });
}
