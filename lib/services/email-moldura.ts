// Moldura dos e-mails da loja: logotipo no alto, título direto, destaque sobre linho, ajuda e versão em texto simples.
// Tabelas e estilos embutidos, medidas para celular na base e aumento só em tela ampla. As cores ficam em cada célula
// e o e-mail se declara claro, para o modo escuro não trocar só o fundo ou só a letra.
import { BRAND } from '@/lib/config/brand';

export interface ModeloEmail {
  assunto: string;
  html: string;
  texto: string;
}

/*
 * Letras do e-mail. A Bodoni Moda e a Jost só aparecem se já estiverem no aparelho (nada é baixado de fora); as
 * seguintes são as mais próximas que os sistemas trazem, e a leitura não depende de nenhuma delas.
 */
export const EMAIL_SERIFA = "'Bodoni Moda', Didot, 'Bodoni 72', 'Bodoni MT', 'Playfair Display', Georgia, 'Times New Roman', serif";
export const EMAIL_SANS = "Jost, 'Avenir Next', Avenir, 'Century Gothic', 'Segoe UI', Helvetica, Arial, sans-serif";
export const EMAIL_CAFE = '#39271f';
/** Uma palavra maior que a coluna quebra dentro dela. As duas regras: há programas de e-mail que só leem a segunda. */
export const EMAIL_QUEBRA = 'overflow-wrap:anywhere;word-break:break-word;';
export const EMAIL_CELULA = `background-color:#f8f4eb;color:${EMAIL_CAFE};text-align:center;${EMAIL_QUEBRA}`;

/** Texto de cliente ou de cadastro dentro do HTML: nada do que foi digitado vira marcação. */
export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface PartesDoEmail {
  assunto: string;
  /** Em HTML, como os demais campos abaixo. Resumo que a caixa de entrada mostra ao lado do assunto. */
  previa: string;
  titulo: string;
  frase: string;
  /** Linhas de tabela entre a frase e a ajuda. */
  corpo: string;
  /** Regras de tela ampla próprias do modelo. */
  estilosAmplos: string;
  /** Texto simples entre o assunto e a ajuda. */
  texto: string[];
}

export function montarEmail(p: PartesDoEmail): ModeloEmail {
  const ajuda = `${BRAND.siteUrl}/ajuda#contato`;
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<meta name="format-detection" content="telephone=no">
<title>${escaparHtml(p.assunto)}</title>
<style>
:root { color-scheme: light only; supported-color-schemes: light only; }
@media (max-width: 359px) {
  .titulo { font-size: 35px !important; }
  .frase { font-size: 15px !important; }
}
@media (min-width: 560px) {
  .marca { font-size: 130px !important; }
  .est { font-size: 17px !important; }
  .titulo { font-size: 62px !important; padding-top: 48px !important; }
  .frase { font-size: 27px !important; padding-top: 42px !important; }
${p.estilosAmplos}  .nota, .ajuda { font-size: 19px !important; }
  .ajuda { padding-top: 48px !important; }
  .direitos { font-size: 17px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background-color:#f8f4eb;color:${EMAIL_CAFE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${p.previa}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f8f4eb" style="background-color:#f8f4eb;">
<tr><td align="center" style="padding:20px 18px 32px;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td class="marca" style="${EMAIL_CELULA}font-family:${EMAIL_SERIFA};font-size:86px;font-variation-settings:'opsz' 30;line-height:1;letter-spacing:-0.03em;">Bossa</td></tr>
<tr><td class="est" style="${EMAIL_CELULA}padding:8px 0 0 0.34em;font-family:${EMAIL_SANS};font-size:12px;line-height:1.4;letter-spacing:0.34em;">EST. 2026</td></tr>
<tr><td class="titulo" style="${EMAIL_CELULA}padding:30px 0 0;font-family:${EMAIL_SERIFA};font-size:38px;font-variation-settings:'opsz' 28;line-height:1.1;letter-spacing:-0.03em;"><h1 style="margin:0;font-family:inherit;font-size:inherit;font-weight:500;line-height:inherit;letter-spacing:inherit;color:${EMAIL_CAFE};">${p.titulo}</h1></td></tr>
<tr><td class="frase" style="${EMAIL_CELULA}padding:26px 0 0;font-family:${EMAIL_SANS};font-size:17px;line-height:1.45;">${p.frase}</td></tr>
${p.corpo}<tr><td class="ajuda" style="${EMAIL_CELULA}padding:34px 0 0;font-family:${EMAIL_SANS};font-size:16px;line-height:1.5;">Precisa de ajuda?<br><a href="${ajuda}" style="display:inline-block;padding:4px 8px;color:${EMAIL_CAFE};text-decoration:underline;text-underline-offset:4px;">Fale conosco</a></td></tr>
<tr><td class="direitos" style="${EMAIL_CELULA}padding:24px 0 0;font-family:${EMAIL_SANS};font-size:13px;line-height:1.5;">© 2026 Bossa. Todos os direitos reservados.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
  const texto = [
    'Bossa',
    BRAND.established,
    '',
    p.assunto,
    '',
    ...p.texto,
    '',
    `Precisa de ajuda? Fale conosco: ${ajuda}`,
    '',
    '© 2026 Bossa. Todos os direitos reservados.',
    '',
  ].join('\n');
  return { assunto: p.assunto, html, texto };
}
