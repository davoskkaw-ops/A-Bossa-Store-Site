// Cadastro com código de verificação de e-mail. A conta só é criada quando o código certo é validado.
// O código nunca é guardado: guarda-se o HMAC com o segredo de sessão. Regras puras em lib/domain.
// Sem provedor de e-mail, o envio é só simulação (fora de produção ou com BOSSA_PREVIEW=1).
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolveAuthSecret } from '@/lib/auth/session-token';
import { BRAND } from '@/lib/config/brand';
import { newId, read, write } from '@/lib/data/repository';
import {
  calcularExpiracao,
  CODIGO_VALIDADE_MS,
  conferirCodigo,
  encerrarCodigosAtivos,
  gerarCodigo,
  LIMITE_TENTATIVAS_POR_EMAIL,
  REENVIO_INTERVALO_MS,
  removerSenha,
  segundosParaReenvio,
  tentativasRecentes,
  type MotivoFalhaCodigo,
} from '@/lib/domain/verificacao-email';
import { canSimulateEmail, mostraCodigoSimulado } from '@/lib/integrations/email-preview';

/** Em produção, a mensagem diz que o envio real não está ligado nesta versão. */
function mensagemEnvioIndisponivel(env: NodeJS.ProcessEnv): string {
  const base = 'O envio do código de verificação por e-mail ainda não está disponível neste ambiente.';
  const producao = env.NODE_ENV === 'production' ? ' O envio real não está ligado nesta versão.' : '';
  return `${base}${producao} A conta não foi criada.`;
}

export interface DadosCadastro {
  name: string;
  email: string;
  passwordHash: string;
}

export type EmissaoCodigo =
  | {
      ok: true;
      verificacaoId: string;
      email: string;
      reenvioEmSegundos: number;
      /** Código da simulação. Não vai ao navegador por aqui: quem responde usa camposVisiveisDaEmissao. */
      codigoSimulado: string;
    }
  | { ok: false; error: string; reenvioEmSegundos?: number };

export type ValidacaoCadastro = { ok: true; userId: string } | { ok: false; error: string; tentativasRestantes?: number };

export const MENSAGEM_FALHA: Record<MotivoFalhaCodigo, string> = {
  nao_encontrado: 'Código inválido. Confira os números ou peça um novo código.',
  usado: 'Este código já foi usado ou substituído. Peça um novo código.',
  expirado: 'Este código expirou. Peça um novo código.',
  esgotado: 'Muitas tentativas com este código. Peça um novo código.',
  incorreto: 'Código incorreto.',
};

export function hashCodigo(codigo: string, secret: string): string {
  return createHmac('sha256', secret).update(codigo).digest('hex');
}

export function confereHash(codigo: string, codeHash: string, secret: string): boolean {
  const esperado = Buffer.from(hashCodigo(codigo, secret), 'hex');
  const guardado = Buffer.from(codeHash, 'hex');
  return guardado.length === esperado.length && timingSafeEqual(esperado, guardado);
}

/** Emite um código novo para o e-mail. Os códigos ainda válidos dele são encerrados. */
export async function emitirCodigoCadastro(dados: DadosCadastro, env: NodeJS.ProcessEnv = process.env): Promise<EmissaoCodigo> {
  // Antes de qualquer escrita: sem envio possível, nada muda e a conta não é criada.
  if (!canSimulateEmail(env)) return { ok: false, error: mensagemEnvioIndisponivel(env) };
  const secret = resolveAuthSecret(env);
  return write((s): EmissaoCodigo => {
    const registros = s.emailVerifications ?? [];
    if (s.users.some((u) => u.email === dados.email)) {
      return { ok: false, error: 'Já existe uma conta com este e-mail. Entre para continuar.' };
    }
    const agora = new Date().toISOString();
    // Os erros dos códigos da última hora somam: trocar de código não zera a conta do e-mail.
    if (tentativasRecentes(registros, dados.email, agora) >= LIMITE_TENTATIVAS_POR_EMAIL) {
      return { ok: false, error: 'Muitas tentativas para este e-mail. Tente de novo em alguns minutos.' };
    }
    const espera = segundosParaReenvio(registros, dados.email, agora);
    if (espera > 0) {
      return { ok: false, error: `Aguarde ${espera} segundos para pedir um novo código.`, reenvioEmSegundos: espera };
    }
    const codigo = gerarCodigo((max) => randomInt(max));
    const verificacaoId = randomUUID();
    s.emailVerifications = [
      ...encerrarCodigosAtivos(registros, dados.email, agora),
      {
        id: verificacaoId,
        email: dados.email,
        name: dados.name,
        passwordHash: dados.passwordHash,
        codeHash: hashCodigo(codigo, secret),
        createdAt: agora,
        expiresAt: calcularExpiracao(agora),
        attempts: 0,
      },
    ];
    return {
      ok: true,
      verificacaoId,
      email: dados.email,
      reenvioEmSegundos: REENVIO_INTERVALO_MS / 1000,
      codigoSimulado: codigo,
    };
  });
}

/**
 * Parte de uma emissão que pode voltar ao navegador. O código simulado só entra quando mostraCodigoSimulado permite:
 * em produção, quem envia o formulário não pode ler o código de um e-mail alheio.
 */
export function camposVisiveisDaEmissao(
  emissao: { codigoSimulado: string },
  env: NodeJS.ProcessEnv = process.env,
): { codigoSimulado?: string } {
  return mostraCodigoSimulado(env) ? { codigoSimulado: emissao.codigoSimulado } : {};
}

/** Reenvia pelo mesmo cadastro. Só depois do intervalo; o código anterior deixa de valer. */
export async function reenviarCodigoCadastro(verificacaoId: string, env: NodeJS.ProcessEnv = process.env): Promise<EmissaoCodigo> {
  const registro = await read((s) => (s.emailVerifications ?? []).find((r) => r.id === verificacaoId));
  if (!registro || registro.usedAt || !registro.passwordHash || registro.finalidade === 'recuperacao') {
    return { ok: false, error: 'Este código não vale mais. Preencha o cadastro de novo para receber outro.' };
  }
  return emitirCodigoCadastro({ name: registro.name, email: registro.email, passwordHash: registro.passwordHash }, env);
}

/** Confere o código. Acerto cria a conta, uma única vez, e marca o código como usado. */
export async function validarCodigoCadastro(
  verificacaoId: string,
  codigo: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ValidacaoCadastro> {
  const secret = resolveAuthSecret(env);
  return write((s): ValidacaoCadastro => {
    s.emailVerifications = s.emailVerifications ?? [];
    const registros = s.emailVerifications;
    // Código de recuperação de senha não cria conta: aqui ele é tratado como inexistente.
    const idx = registros.findIndex((r) => r.id === verificacaoId && r.finalidade !== 'recuperacao');
    const agora = new Date().toISOString();
    const resultado = conferirCodigo(idx >= 0 ? registros[idx] : undefined, codigo, agora, (c, h) => confereHash(c, h, secret));
    // Grava tentativas e uso, inclusive nas falhas. Ao validar, o registro guardado não leva mais a senha.
    if (idx >= 0 && resultado.registro) {
      registros[idx] = resultado.ok ? removerSenha(resultado.registro) : resultado.registro;
    }
    if (!resultado.ok) {
      const restantes = resultado.tentativasRestantes;
      const aviso =
        restantes === undefined ? '' : restantes === 1 ? ' Resta 1 tentativa.' : ` Restam ${restantes} tentativas.`;
      return { ok: false, error: `${MENSAGEM_FALHA[resultado.motivo]}${aviso}`, tentativasRestantes: restantes };
    }
    const { registro } = resultado;
    if (!registro.passwordHash) return { ok: false, error: MENSAGEM_FALHA.usado };
    if (s.users.some((u) => u.email === registro.email)) {
      return { ok: false, error: 'Já existe uma conta com este e-mail. Entre para continuar.' };
    }
    const userId = newId('u');
    s.users.push({
      id: userId,
      name: registro.name,
      email: registro.email,
      passwordHash: registro.passwordHash,
      roles: ['cliente'],
      favorites: [],
      addresses: [],
      createdAt: agora,
    });
    return { ok: true, userId };
  });
}

/** Correção de e-mail: o código atual deixa de valer antes de o cadastro ser refeito. */
export async function cancelarCodigoCadastro(verificacaoId: string): Promise<void> {
  await write((s) => {
    const registros = s.emailVerifications ?? [];
    const alvo = registros.find((r) => r.id === verificacaoId);
    if (!alvo) return;
    s.emailVerifications = encerrarCodigosAtivos(registros, alvo.email, new Date().toISOString());
  });
}

export interface ModeloEmail {
  assunto: string;
  html: string;
  texto: string;
}

/*
 * Letras do e-mail. A Bodoni Moda e a Jost só aparecem se já estiverem no aparelho (nada é baixado de fora); as
 * seguintes são as mais próximas que os sistemas trazem, e a leitura não depende de nenhuma delas.
 */
const EMAIL_SERIFA = "'Bodoni Moda', Didot, 'Bodoni 72', 'Bodoni MT', 'Playfair Display', Georgia, 'Times New Roman', serif";
const EMAIL_SANS = "Jost, 'Avenir Next', Avenir, 'Century Gothic', 'Segoe UI', Helvetica, Arial, sans-serif";
const EMAIL_CAFE = '#39271f';

/** Textos que mudam entre o e-mail do cadastro e o da recuperação de senha. A composição é a mesma. */
const TEXTOS_EMAIL = {
  cadastro: {
    assunto: 'Confirme seu e-mail',
    titulo: 'Confirme seu <span style="white-space:nowrap;">e-mail</span>',
    frase: 'Para concluir seu cadastro na Bossa,<br>digite este código no site.',
    fraseTexto: 'Para concluir seu cadastro na Bossa, digite este código no site:',
    nota: 'Se você não solicitou este cadastro, ignore este <span style="white-space:nowrap;">e-mail.</span>',
    notaTexto: 'Se você não solicitou este cadastro, ignore este e-mail.',
  },
  recuperacao: {
    assunto: 'Crie uma nova senha',
    titulo: 'Crie uma nova senha',
    frase: 'Para criar uma nova senha na Bossa,<br>digite este código no site.',
    fraseTexto: 'Para criar uma nova senha na Bossa, digite este código no site:',
    nota: 'Se você não pediu uma nova senha, ignore este <span style="white-space:nowrap;">e-mail.</span> Sua senha continua a mesma.',
    notaTexto: 'Se você não pediu uma nova senha, ignore este e-mail. Sua senha continua a mesma.',
  },
} as const;

/**
 * Mensagem do código, pronta para quando houver provedor de envio (hoje nenhum e-mail sai da loja). Serve ao
 * cadastro e à recuperação de senha, com a mesma composição.
 * Tabelas e estilos embutidos, medidas para celular na base e aumento só em tela ampla. As cores ficam em cada célula
 * e o e-mail se declara claro, para o modo escuro não trocar só o fundo ou só a letra.
 */
export function modeloEmailCodigo(codigo: string, finalidade: keyof typeof TEXTOS_EMAIL = 'cadastro'): ModeloEmail {
  if (!/^\d{6}$/.test(codigo)) throw new Error('O código do e-mail precisa ter seis dígitos.');
  const t = TEXTOS_EMAIL[finalidade];
  const emGrupos = `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
  const validade = `${Math.round(CODIGO_VALIDADE_MS / 60000)} minutos`;
  const ajuda = `${BRAND.siteUrl}/ajuda#contato`;
  const celula = `background-color:#f8f4eb;color:${EMAIL_CAFE};text-align:center;`;
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<meta name="format-detection" content="telephone=no">
<title>${t.assunto}</title>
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
  .codigo { font-size: 104px !important; padding-top: 22px !important; padding-bottom: 22px !important; }
  .sigilo { font-size: 28px !important; padding-top: 40px !important; }
  .nota, .ajuda { font-size: 19px !important; }
  .ajuda { padding-top: 48px !important; }
  .direitos { font-size: 17px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background-color:#f8f4eb;color:${EMAIL_CAFE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">Use o código no site da Bossa. Ele vale por ${validade}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f8f4eb" style="background-color:#f8f4eb;">
<tr><td align="center" style="padding:20px 18px 32px;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td class="marca" style="${celula}font-family:${EMAIL_SERIFA};font-size:86px;font-variation-settings:'opsz' 30;line-height:1;letter-spacing:-0.03em;">Bossa</td></tr>
<tr><td class="est" style="${celula}padding:8px 0 0 0.34em;font-family:${EMAIL_SANS};font-size:12px;line-height:1.4;letter-spacing:0.34em;">EST. 2026</td></tr>
<tr><td class="titulo" style="${celula}padding:30px 0 0;font-family:${EMAIL_SERIFA};font-size:38px;font-variation-settings:'opsz' 28;line-height:1.1;letter-spacing:-0.03em;"><h1 style="margin:0;font-family:inherit;font-size:inherit;font-weight:500;line-height:inherit;letter-spacing:inherit;color:${EMAIL_CAFE};">${t.titulo}</h1></td></tr>
<tr><td class="frase" style="${celula}padding:26px 0 0;font-family:${EMAIL_SANS};font-size:17px;line-height:1.45;">${t.frase}</td></tr>
<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="codigo" align="center" bgcolor="#efe7d9" style="padding:14px 4px;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SERIFA};font-size:64px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.1;letter-spacing:0.03em;white-space:nowrap;-webkit-user-select:all;user-select:all;">${emGrupos}</td></tr></table>
</td></tr>
<tr><td class="sigilo" style="${celula}padding:28px 0 0;font-family:${EMAIL_SANS};font-size:20px;font-weight:500;line-height:1.4;">Não compartilhe este código.</td></tr>
<tr><td class="nota" style="${celula}padding:10px 0 0;font-family:${EMAIL_SANS};font-size:14px;line-height:1.5;">${t.nota}</td></tr>
<tr><td class="ajuda" style="${celula}padding:34px 0 0;font-family:${EMAIL_SANS};font-size:16px;line-height:1.5;">Precisa de ajuda?<br><a href="${ajuda}" style="display:inline-block;padding:4px 8px;color:${EMAIL_CAFE};text-decoration:underline;text-underline-offset:4px;">Fale conosco</a></td></tr>
<tr><td class="direitos" style="${celula}padding:24px 0 0;font-family:${EMAIL_SANS};font-size:13px;line-height:1.5;">© 2026 Bossa. Todos os direitos reservados.</td></tr>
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
    t.assunto,
    '',
    t.fraseTexto,
    '',
    emGrupos,
    '',
    `O código vale por ${validade}. Não compartilhe este código.`,
    t.notaTexto,
    '',
    `Precisa de ajuda? Fale conosco: ${ajuda}`,
    '',
    '© 2026 Bossa. Todos os direitos reservados.',
    '',
  ].join('\n');
  return { assunto: t.assunto, html, texto };
}
