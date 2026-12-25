// E-mail "Sua peça voltou", com a mesma composição dos e-mails de pedido. A gestão edita o texto em Configurações.
import { BRAND } from '@/lib/config/brand';
import type { TextoDeEmail } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import { EMAILS_EDITAVEIS, preencher } from '@/lib/domain/textos-email';
import { EMAIL_CAFE, EMAIL_QUEBRA, EMAIL_SANS, EMAIL_SERIFA, escaparHtml, montarEmail, type ModeloEmail } from './email-moldura';
import { botaoDoEmail, fraseDoEmail } from './emails-pedido';

const POR_QUE_RECEBEU = 'Você recebeu este e-mail porque pediu este aviso na página da peça.';

export interface PecaQueVoltou {
  nome: string;
  /** Cor, tamanho ou volume. Vazio quando a peça tem uma opção só. */
  opcao: string;
  precoCents: number;
  slug: string;
}

const ESTILOS_AMPLOS = `  .peca { font-size: 48px !important; }
  .linha, .detalhe { font-size: 19px !important; }
`;

const sobreLinho = (classe: string, espaco: string, letra: string, texto: string) =>
  `<tr><td class="${classe}" align="center" bgcolor="#efe7d9" style="padding:${espaco};background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;${EMAIL_QUEBRA}${letra}">${escaparHtml(texto)}</td></tr>\n`;

export function modeloEmailReposicao(p: PecaQueVoltou, texto: TextoDeEmail = EMAILS_EDITAVEIS.reposicao.padrao): ModeloEmail {
  const valores = { peca: p.nome, opcao: p.opcao || 'única' };
  const [assunto, saudacao, abertura, fechamento] = [texto.assunto, texto.saudacao, texto.abertura, texto.fechamento].map((t) => preencher(t, valores));
  const link = `${BRAND.siteUrl}/produto/${encodeURIComponent(p.slug)}`;
  const valor = formatBRL(p.precoCents);
  return montarEmail({
    assunto,
    previa: escaparHtml(abertura),
    titulo: escaparHtml(saudacao),
    frase: escaparHtml(abertura).replace(/\n/g, '<br>'),
    corpo: `<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${sobreLinho('peca', '22px 14px 0', `font-family:${EMAIL_SERIFA};font-size:32px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.15;`, p.nome)}${sobreLinho('detalhe', '10px 14px 22px', `font-family:${EMAIL_SANS};font-size:15px;line-height:1.45;`, [p.opcao, valor].filter(Boolean).join(' · '))}</table>\n</td></tr>\n${
      fechamento ? fraseDoEmail('nota', fechamento) : ''
    }${botaoDoEmail(link, 'Ver a peça')}${fraseDoEmail('nota', POR_QUE_RECEBEU)}`,
    estilosAmplos: ESTILOS_AMPLOS,
    texto: [
      saudacao,
      '',
      abertura,
      '',
      `${[p.nome, p.opcao].filter(Boolean).join(', ')}: ${valor}`,
      ...(fechamento ? ['', fechamento] : []),
      '',
      `Ver a peça: ${link}`,
      '',
      POR_QUE_RECEBEU,
    ],
  });
}
