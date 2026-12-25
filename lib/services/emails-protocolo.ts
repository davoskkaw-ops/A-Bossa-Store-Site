// E-mail sobre uma troca ou devolução: aprovada, recusada ou concluída. Mesma moldura e mesma caixa de saída dos
// e-mails do pedido (emails-pedido.ts): nada é enviado daqui, a mensagem fica pronta para a gestão ver. A gestão edita o
// texto de cada situação em Configurações.
import { BRAND } from '@/lib/config/brand';
import type { Exchange, ModeloDeEmail, Order, StoreState, TextoDeEmail } from '@/lib/data/types';
import { SITUACAO_PROTOCOLO, TIPO_PROTOCOLO } from '@/lib/domain/atendimento';
import { formatBRL } from '@/lib/domain/money';
import { EMAILS_EDITAVEIS, preencher, semLinhaDoValor, textosDeEmail } from '@/lib/domain/textos-email';
import { EMAIL_CAFE, EMAIL_QUEBRA, EMAIL_SANS, EMAIL_SERIFA, escaparHtml, montarEmail, type ModeloEmail } from './email-moldura';
import { botaoDoEmail, fraseDoEmail } from './emails-pedido';

type SituacaoComEmail = Extract<Exchange['status'], 'aprovada' | 'recusada' | 'concluida'>;

const MODELO: Record<SituacaoComEmail, ModeloDeEmail> = { aprovada: 'protocolo-aprovado', recusada: 'protocolo-recusado', concluida: 'protocolo-concluido' };

/** Assunto, saudação, abertura e fechamento com os dados do protocolo. */
function preenchido(texto: TextoDeEmail, o: Order, t: Exchange, peca: string | undefined): TextoDeEmail {
  const tipo = TIPO_PROTOCOLO[t.kind ?? 'troca'];
  const valor = t.kind === 'devolucao' && t.refundCents ? formatBRL(t.refundCents) : undefined;
  const valores = {
    nome: o.customerName.trim().split(/\s+/)[0],
    numero_do_pedido: `#${o.number}`,
    protocolo: t.protocolo,
    tipo: tipo.toLowerCase(),
    peca: peca ?? 'peça',
    valor_a_devolver: valor,
  };
  const pronto = (modelo: string) => preencher((valor ? modelo : semLinhaDoValor(modelo)).replace(/(^|[.!?]\s+|\n)\{tipo\}/g, `$1${tipo}`), valores);
  return { assunto: pronto(texto.assunto), saudacao: pronto(texto.saudacao), abertura: pronto(texto.abertura), fechamento: pronto(texto.fechamento) };
}

const ESTILOS_AMPLOS = `  .rotulo { font-size: 19px !important; padding-top: 26px !important; }
  .rastreio { font-size: 40px !important; padding-bottom: 30px !important; }
  .linha { font-size: 19px !important; }
`;

export function modeloEmailProtocolo(o: Order, t: Exchange, status: SituacaoComEmail, orientacao = '', texto: TextoDeEmail = EMAILS_EDITAVEIS[MODELO[status]].padrao): ModeloEmail {
  const situacao = SITUACAO_PROTOCOLO[status];
  const item = o.items.find((i) => i.sku === t.sku);
  const link = `${BRAND.siteUrl}/conta/pedidos/${encodeURIComponent(o.id)}`;
  const { assunto, saudacao, abertura, fechamento } = preenchido(texto, o, t, item?.name);
  // Na aprovação, o fechamento diz o que fazer agora: a orientação que a equipe escreveu para este caso toma o lugar dele.
  const nota = orientacao || (status === 'aprovada' ? fechamento : '');
  const fim = status === 'aprovada' ? '' : fechamento;
  const linhas: [string, string][] = [
    ['Peça', [item?.name, item?.optionsLabel, t.qty === 1 ? '1 unidade' : `${t.qty} unidades`].filter(Boolean).join(', ')],
    ['Situação', situacao],
  ];
  if (status === 'aprovada' && t.refundCents) linhas.push(['Valor a devolver', formatBRL(t.refundCents)]);

  const celula = `background-color:#f8f4eb;color:${EMAIL_CAFE};font-family:${EMAIL_SANS};font-size:15px;line-height:1.45;border-top:1px solid #d5c9ba;`;
  const filas = linhas
    .map(([rotulo, valor]) => `<tr><td class="linha" align="left" valign="top" style="${celula}padding:12px 12px 12px 0;white-space:nowrap;">${rotulo}</td><td class="linha" align="right" valign="top" style="${celula}${EMAIL_QUEBRA}padding:12px 0;">${escaparHtml(valor)}</td></tr>\n`)
    .join('');
  const corpo = `<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="rotulo" align="center" bgcolor="#efe7d9" style="padding:16px 8px 0;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SANS};font-size:15px;line-height:1.4;">Protocolo</td></tr>
<tr><td class="rastreio" align="center" bgcolor="#efe7d9" style="padding:6px 8px 20px;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SERIFA};font-size:26px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.15;letter-spacing:0.04em;word-break:break-all;-webkit-user-select:all;user-select:all;">${escaparHtml(t.protocolo)}</td></tr></table>
</td></tr>
${nota ? fraseDoEmail('nota', nota) : ''}<tr><td style="padding:26px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${filas}</table>
</td></tr>
${fim ? fraseDoEmail('nota', fim) : ''}${botaoDoEmail(link, 'Ver o pedido')}`;

  return montarEmail({
    assunto,
    previa: escaparHtml(abertura),
    titulo: escaparHtml(saudacao),
    frase: escaparHtml(abertura).replace(/\n/g, '<br>'),
    corpo,
    estilosAmplos: ESTILOS_AMPLOS,
    texto: [
      // O assunto já abre a versão em texto: a saudação só entra quando diz outra coisa.
      ...(assunto.startsWith(saudacao) ? [] : [saudacao, '']),
      abertura,
      '',
      `Protocolo: ${t.protocolo}`,
      ...(nota ? ['', nota] : []),
      '',
      ...linhas.map(([rotulo, valor]) => `${rotulo}: ${valor}`),
      ...(fim ? ['', fim] : []),
      '',
      `Ver o pedido: ${link}`,
    ],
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
  const { assunto, html, texto } = modeloEmailProtocolo(order, t, status, orientacao, textosDeEmail(state)[MODELO[status]]);
  caixa.push({ id, kind: 'protocolo', orderId: order.id, to: cliente.email, subject: assunto, html, text: texto, status: 'nao_enviada', createdAt: at });
}
