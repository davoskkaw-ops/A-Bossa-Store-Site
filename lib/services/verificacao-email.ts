// Cadastro com código de verificação de e-mail. A conta só é criada quando o código certo é validado.
// O código nunca é guardado: guarda-se o HMAC com o segredo de sessão. Regras puras em lib/domain.
// Sem provedor de e-mail, o envio é só simulação (fora de produção ou com BOSSA_PREVIEW=1).
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolveAuthSecret } from '@/lib/auth/session-token';
import { newId, read, write } from '@/lib/data/repository';
import type { EmailVerificationRecord, TextoDeEmail } from '@/lib/data/types';
import { EMAILS_EDITAVEIS, mudancasDeEmail, preencher } from '@/lib/domain/textos-email';
import {
  calcularExpiracao,
  CODIGO_VALIDADE_MS,
  conferirCodigo,
  encerrarCodigosAtivos,
  gerarCodigo,
  quandoPedirCodigo,
  REENVIO_INTERVALO_MS,
  removerSenha,
  segundosParaReenvio,
  segundosPeloLimite,
  type MotivoFalhaCodigo,
  type ResultadoCodigo,
} from '@/lib/domain/verificacao-email';
import { canSimulateEmail, mostraCodigoSimulado } from '@/lib/integrations/email-preview';
import { EMAIL_CAFE, EMAIL_CELULA, EMAIL_SANS, EMAIL_SERIFA, escaparHtml, montarEmail, type ModeloEmail } from './email-moldura';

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

export interface RecusaDeCodigo {
  ok: false;
  error: string;
  tentativasRestantes?: number;
  /** Só vem quando o limite de erros do e-mail adia o próximo código. */
  reenvioEmSegundos?: number;
}

export type ValidacaoCadastro = { ok: true; userId: string } | RecusaDeCodigo;

const PEDIR_OUTRO = ' Peça um novo código.';

const MENSAGEM_FALHA: Record<MotivoFalhaCodigo, string> = {
  nao_encontrado: 'Código inválido. Confira os números ou peça um novo código.',
  usado: 'Este código já foi usado ou substituído.',
  expirado: 'Este código expirou.',
  esgotado: 'Muitas tentativas com este código.',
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

/**
 * Resposta a um código recusado, no cadastro e na nova senha. Quando o e-mail chega ao limite de erros, a orientação
 * é a hora em que outro código pode ser pedido: mandar pedir agora levaria a uma recusa.
 */
export function recusarCodigo(
  resultado: Extract<ResultadoCodigo, { ok: false }>,
  registros: EmailVerificationRecord[],
  agora: string,
): RecusaDeCodigo {
  const { motivo, registro, tentativasRestantes: restantes } = resultado;
  const partes = [MENSAGEM_FALHA[motivo]];
  if (restantes !== undefined) partes.push(restantes === 1 ? ' Resta 1 tentativa.' : ` Restam ${restantes} tentativas.`);
  const espera = registro ? segundosPeloLimite(registros, registro.email, agora) : 0;
  if (espera > 0) partes.push(` ${quandoPedirCodigo(agora, espera)}`);
  else if (registro && restantes === undefined) partes.push(PEDIR_OUTRO);
  return {
    ok: false,
    error: partes.join(''),
    tentativasRestantes: restantes,
    ...(espera > 0 ? { reenvioEmSegundos: espera } : {}),
  };
}

/** Recusa de um pedido de código: limite de erros do e-mail ou intervalo entre envios. Null quando pode enviar. */
export function recusarPedidoDeCodigo(
  registros: EmailVerificationRecord[],
  email: string,
  agora: string,
): Extract<EmissaoCodigo, { ok: false }> | null {
  // Os erros dos códigos da última hora somam: trocar de código não zera a conta do e-mail.
  const limite = segundosPeloLimite(registros, email, agora);
  if (limite > 0) {
    return { ok: false, error: `Muitas tentativas para este e-mail. ${quandoPedirCodigo(agora, limite)}`, reenvioEmSegundos: limite };
  }
  const espera = segundosParaReenvio(registros, email, agora);
  if (espera > 0) {
    return { ok: false, error: `Aguarde ${espera} segundos para pedir um novo código.`, reenvioEmSegundos: espera };
  }
  return null;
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
    const recusa = recusarPedidoDeCodigo(registros, dados.email, agora);
    if (recusa) return recusa;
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
    if (!resultado.ok) return recusarCodigo(resultado, registros, agora);
    const { registro } = resultado;
    if (!registro.passwordHash) return { ok: false, error: `${MENSAGEM_FALHA.usado}${PEDIR_OUTRO}` };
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

const emHtml = (texto: string) => escaparHtml(texto).replace(/\n/g, '<br>');

/** O texto padrão tem quebras de linha pensadas para o celular; o que a gestão escreve entra como texto simples. */
function textoDoCodigo(finalidade: keyof typeof TEXTOS_EMAIL, validade: string, publicado?: TextoDeEmail) {
  const padrao = TEXTOS_EMAIL[finalidade];
  if (!publicado || mudancasDeEmail(EMAILS_EDITAVEIS[finalidade].padrao, publicado).length === 0) return { ...padrao, fechamento: '' };
  const valores = { validade_do_codigo: validade };
  const [saudacao, abertura] = [preencher(publicado.saudacao, valores), preencher(publicado.abertura, valores)];
  return {
    ...padrao,
    assunto: preencher(publicado.assunto, valores),
    titulo: emHtml(saudacao),
    frase: emHtml(abertura),
    fraseTexto: `${saudacao}\n\n${abertura}`,
    fechamento: preencher(publicado.fechamento, valores),
  };
}

/**
 * Mensagem do código, pronta para quando houver provedor de envio (hoje nenhum e-mail sai da loja). Serve ao
 * cadastro e à recuperação de senha, com a mesma composição. `publicado` é o texto que a gestão escreveu em
 * Configurações: troca assunto, saudação e abertura e acrescenta o fechamento. O código e os avisos de segurança ficam.
 */
export function modeloEmailCodigo(codigo: string, finalidade: keyof typeof TEXTOS_EMAIL = 'cadastro', publicado?: TextoDeEmail): ModeloEmail {
  if (!/^\d{6}$/.test(codigo)) throw new Error('O código do e-mail precisa ter seis dígitos.');
  const emGrupos = `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
  const validade = `${Math.round(CODIGO_VALIDADE_MS / 60000)} minutos`;
  const t = textoDoCodigo(finalidade, validade, publicado);
  return montarEmail({
    assunto: t.assunto,
    previa: `Use o código no site da Bossa. Ele vale por ${validade}.`,
    titulo: t.titulo,
    frase: t.frase,
    estilosAmplos: `  .codigo { font-size: 104px !important; padding-top: 22px !important; padding-bottom: 22px !important; }
  .sigilo { font-size: 28px !important; padding-top: 40px !important; }
`,
    corpo: `<tr><td style="padding:28px 0 0;background-color:#f8f4eb;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="codigo" align="center" bgcolor="#efe7d9" style="padding:14px 4px;background-color:#efe7d9;color:${EMAIL_CAFE};text-align:center;font-family:${EMAIL_SERIFA};font-size:64px;font-weight:500;font-variation-settings:'opsz' 18;line-height:1.1;letter-spacing:0.03em;white-space:nowrap;-webkit-user-select:all;user-select:all;">${emGrupos}</td></tr></table>
</td></tr>
<tr><td class="sigilo" style="${EMAIL_CELULA}padding:28px 0 0;font-family:${EMAIL_SANS};font-size:20px;font-weight:500;line-height:1.4;">Não compartilhe este código.</td></tr>
<tr><td class="nota" style="${EMAIL_CELULA}padding:10px 0 0;font-family:${EMAIL_SANS};font-size:14px;line-height:1.5;">${t.nota}</td></tr>
${t.fechamento ? `<tr><td class="nota" style="${EMAIL_CELULA}padding:22px 0 0;font-family:${EMAIL_SANS};font-size:15px;line-height:1.5;">${emHtml(t.fechamento)}</td></tr>\n` : ''}`,
    texto: [
      t.fraseTexto,
      '',
      emGrupos,
      '',
      `O código vale por ${validade}. Não compartilhe este código.`,
      t.notaTexto,
      ...(t.fechamento ? ['', t.fechamento] : []),
    ],
  });
}
