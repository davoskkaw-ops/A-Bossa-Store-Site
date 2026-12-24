// E-mail sobre uma troca ou devolução: aprovada, recusada ou concluída. Mesma moldura e mesma caixa de saída dos
// e-mails do pedido (emails-pedido.ts): nada é enviado daqui, a mensagem fica pronta para a gestão ver.
import { BRAND } from '@/lib/config/brand';
import type { Exchange, Order, StoreState } from '@/lib/data/types';
import { SITUACAO_PROTOCOLO, TIPO_PROTOCOLO } from '@/lib/domain/atendimento';
import { formatBRL } from '@/lib/domain/money';
import { EMAIL_CAFE, EMAIL_CELULA, EMAIL_SANS, EMAIL_SERIFA, escaparHtml, montarEmail, type ModeloEmail } from './email-moldura';

type SituacaoComEmail = Extract<Exchange['status'], 'aprovada' | 'recusada' | 'concluida'>;

const FRASE: Record<SituacaoComEmail, (tipo: string, pedido: string) => string> = {
  aprovada: (tipo, pedido) => `Seu pedido de ${tipo} de uma peça do pedido ${pedido} foi aprovado.`,
  recusada: (tipo, pedido) => `Seu pedido de ${tipo} de uma peça do pedido ${pedido} não foi aceito.`,
  concluida: (tipo, pedido) => `A ${tipo} da peça do pedido ${pedido} foi concluída.`,
};

const ESTILOS_AMPLOS = `  .rotulo { font-size: 19px !important; padding-top: 26px !important; }
  .rastreio { font-size: 40px !important; padding-bottom: 30px !important; }
  .linha { font-size: 19px !important; }
`;

export function modeloEmailProtocolo(o: Order, t: Exchange, status: SituacaoComEmail, orientacao = ''): ModeloEmail {
  const tipo = TIPO_PROTOCOLO[t.kind ?? 'troca'];
  const pedido = `#${o.number}`;
  const situacao = SITUACAO_PROTOCOLO[status];
  const item = o.items.find((i) => i.sku === t.sku);
  const link = `${BRAND.siteUrl}/conta/pedidos/${encodeURIComponent(o.id)}`;
  const titulo = `${tipo} ${situacao.toLowerCase()}`;
  const frase = FRASE[status](tipo.toLowerCase(), pedido);
  const nota = orientacao || (status === 'aprovada' ? 'Antes de enviar a peça, fale com o atendimento para combinar os próximos passos.' : '');
  const linhas: [string, string][] = [
    ['Peça', [item?.name, item?.optionsLabel, t.qty === 1 ? '1 unidade' : `${t.qty} unidades`].filter(Boolean).join(', ')],
    ['Situação', situacao],
  ];
  if (status === 'aprovada' && t.refundCents) linhas.push(['Valor a devolver', formatBRL(t.refundCents)]);

  const celula = `background-color:#f8f4eb;color:${EMAIL_CAFE};font-family:${EMAIL_SANS};font-size:15px;line-height:1.45;border-top:1px solid #d5c9ba;`;
  const filas = linhas
    .map(([rotulo, valor]) => `<tr><td class="linha" align="left" valign="top" style="${celula}padding:12px 12px 12px 0;white-space:nowrap;">${rotulo}</td><td class="linha" align="right" valign="top" style="${celula}padding:12px 0;">${escaparHtml(valor)}</td></tr>\n`)
    .join('');
  const corpo = `<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="rotulo" align="center" bgcolor="#efe7d9" style="padding:16px 8px 0;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SANS};font-size:15px;line-height:1.4;">Protocolo</td></tr>
<tr><td class="rastreio" align="center" bgcolor="#efe7d9" style="padding:6px 8px 20px;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SERIFA};font-size:26px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.15;letter-spacing:0.04em;word-break:break-all;-webkit-user-select:all;user-select:all;">${escaparHtml(t.protocolo)}</td></tr></table>
</td></tr>
${nota ? `<tr><td class="nota" style="${EMAIL_CELULA}padding:22px 0 0;font-family:${EMAIL_SANS};font-size:15px;line-height:1.5;">${escaparHtml(nota).replace(/\n/g, '<br>')}</td></tr>\n` : ''}<tr><td style="padding:26px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${filas}</table>
</td></tr>
<tr><td class="linha" align="center" style="${EMAIL_CELULA}padding:26px 0 0;font-family:${EMAIL_SANS};font-size:16px;line-height:1.5;"><a href="${link}" style="display:inline-block;padding:13px 28px;border-radius:2px;background-color:${EMAIL_CAFE};color:#f8f4eb;text-decoration:none;">Ver o pedido</a></td></tr>
`;

  return montarEmail({
    assunto: `${titulo}: protocolo ${t.protocolo}`,
    previa: frase,
    titulo,
    frase,
    corpo,
    estilosAmplos: ESTILOS_AMPLOS,
    texto: [frase, '', `Protocolo: ${t.protocolo}`, ...(nota ? ['', nota] : []), '', ...linhas.map(([rotulo, valor]) => `${rotulo}: ${valor}`), '', `Ver o pedido: ${link}`],
  });
}

/** Deixa pronta a mensagem da mudança de situação. Cada situação só prepara uma, e as intermediárias, nenhuma. */
export function prepararEmailDoProtocolo(state: StoreState, order: Order, t: Exchange, orientacao: string, at: string): void {
  const status = t.status;
  if (status !== 'aprovada' && status !== 'recusada' && status !== 'concluida') return;
  const id = ['protocolo', t.id, status].join(':');
  const caixa = (state.orderEmails ??= []);
  const cliente = state.users.find((u) => u.id === order.customerId);
  if (!cliente || caixa.some((m) => m.id === id)) return;
  const { assunto, html, texto } = modeloEmailProtocolo(order, t, status, orientacao);
  caixa.push({ id, kind: 'protocolo', orderId: order.id, to: cliente.email, subject: assunto, html, text: texto, status: 'nao_enviada', createdAt: at });
}
