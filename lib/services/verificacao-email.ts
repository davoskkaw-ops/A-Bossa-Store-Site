// Cadastro com código de verificação de e-mail. A conta só é criada quando o código certo é validado.
// O código nunca é guardado: guarda-se o HMAC com o segredo de sessão. Regras puras em lib/domain.
// Sem provedor de e-mail, o envio é só simulação (fora de produção ou com BOSSA_PREVIEW=1).
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolveAuthSecret } from '@/lib/auth/session-token';
import { newId, read, write } from '@/lib/data/repository';
import {
  calcularExpiracao,
  conferirCodigo,
  encerrarCodigosAtivos,
  gerarCodigo,
  REENVIO_INTERVALO_MS,
  segundosParaReenvio,
  type MotivoFalhaCodigo,
} from '@/lib/domain/verificacao-email';
import { canSimulateEmail } from '@/lib/integrations/email-preview';

const ENVIO_INDISPONIVEL =
  'O envio do código de verificação por e-mail ainda não está disponível neste ambiente. A conta não foi criada.';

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
      /** Presente só quando o envio é simulado. Nunca vem em ambiente de envio real. */
      codigoSimulado: string;
    }
  | { ok: false; error: string; reenvioEmSegundos?: number };

export type ValidacaoCadastro = { ok: true; userId: string } | { ok: false; error: string; tentativasRestantes?: number };

const MENSAGEM_FALHA: Record<MotivoFalhaCodigo, string> = {
  nao_encontrado: 'Código inválido. Confira os números ou peça um novo código.',
  usado: 'Este código já foi usado ou substituído. Peça um novo código.',
  expirado: 'Este código expirou. Peça um novo código.',
  esgotado: 'Muitas tentativas com este código. Peça um novo código.',
  incorreto: 'Código incorreto.',
};

function hashCodigo(codigo: string, secret: string): string {
  return createHmac('sha256', secret).update(codigo).digest('hex');
}

function confereHash(codigo: string, codeHash: string, secret: string): boolean {
  const esperado = Buffer.from(hashCodigo(codigo, secret), 'hex');
  const guardado = Buffer.from(codeHash, 'hex');
  return guardado.length === esperado.length && timingSafeEqual(esperado, guardado);
}

/** Emite um código novo para o e-mail. Os códigos ainda válidos dele são encerrados. */
export async function emitirCodigoCadastro(dados: DadosCadastro, env: NodeJS.ProcessEnv = process.env): Promise<EmissaoCodigo> {
  // Antes de qualquer escrita: sem envio possível, nada muda e a conta não é criada.
  if (!canSimulateEmail(env)) return { ok: false, error: ENVIO_INDISPONIVEL };
  const secret = resolveAuthSecret(env);
  return write((s): EmissaoCodigo => {
    const registros = s.emailVerifications ?? [];
    if (s.users.some((u) => u.email === dados.email)) {
      return { ok: false, error: 'Já existe uma conta com este e-mail. Entre para continuar.' };
    }
    const agora = new Date().toISOString();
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

/** Reenvia pelo mesmo cadastro. Só depois do intervalo; o código anterior deixa de valer. */
export async function reenviarCodigoCadastro(verificacaoId: string, env: NodeJS.ProcessEnv = process.env): Promise<EmissaoCodigo> {
  const registro = await read((s) => (s.emailVerifications ?? []).find((r) => r.id === verificacaoId));
  if (!registro || registro.usedAt) {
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
    const idx = registros.findIndex((r) => r.id === verificacaoId);
    const agora = new Date().toISOString();
    const resultado = conferirCodigo(idx >= 0 ? registros[idx] : undefined, codigo, agora, (c, h) => confereHash(c, h, secret));
    // Grava tentativas e uso, inclusive nas falhas.
    if (idx >= 0 && resultado.registro) registros[idx] = resultado.registro;
    if (!resultado.ok) {
      const restantes = resultado.tentativasRestantes;
      const aviso =
        restantes === undefined ? '' : restantes === 1 ? ' Resta 1 tentativa.' : ` Restam ${restantes} tentativas.`;
      return { ok: false, error: `${MENSAGEM_FALHA[resultado.motivo]}${aviso}`, tentativasRestantes: restantes };
    }
    const { registro } = resultado;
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
