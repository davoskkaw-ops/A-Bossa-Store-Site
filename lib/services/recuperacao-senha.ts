// Recuperação de senha por código de seis dígitos enviado ao e-mail da conta. Usa as regras do cadastro
// (validade, tentativas por código e por e-mail, intervalo de reenvio) e o mesmo registro, com finalidade própria:
// um código de cadastro não redefine senha, e um código de recuperação não cria conta.
// A resposta ao pedido é igual com ou sem conta, então quem pede não descobre se o e-mail está cadastrado.
import { randomInt, randomUUID } from 'node:crypto';
import { hashPassword } from '@/lib/auth/password';
import { resolveAuthSecret } from '@/lib/auth/session-token';
import { read, write } from '@/lib/data/repository';
import type { Role } from '@/lib/data/types';
import { isAccountActive, revokeAllSessions } from '@/lib/domain/sessions';
import {
  calcularExpiracao,
  conferirCodigo,
  encerrarCodigosAtivos,
  gerarCodigo,
  LIMITE_TENTATIVAS_POR_EMAIL,
  REENVIO_INTERVALO_MS,
  segundosParaReenvio,
  tentativasRecentes,
} from '@/lib/domain/verificacao-email';
import { canSimulateEmail } from '@/lib/integrations/email-preview';
import { confereHash, hashCodigo, MENSAGEM_FALHA, type EmissaoCodigo } from './verificacao-email';

export type RedefinicaoSenha =
  | { ok: true; userId: string; roles: Role[] }
  | { ok: false; error: string; tentativasRestantes?: number };

/**
 * Emite o código de recuperação e encerra os códigos ainda válidos do e-mail.
 * O registro é criado mesmo sem conta com o e-mail: o código de um e-mail sem conta não redefine nada.
 */
export async function emitirCodigoRecuperacao(email: string, env: NodeJS.ProcessEnv = process.env): Promise<EmissaoCodigo> {
  // Antes de qualquer escrita: sem envio possível, nada muda.
  if (!canSimulateEmail(env)) {
    return { ok: false, error: 'O envio do código por e-mail ainda não está disponível. Fale com o atendimento para recuperar o acesso.' };
  }
  const secret = resolveAuthSecret(env);
  return write((s): EmissaoCodigo => {
    const registros = s.emailVerifications ?? [];
    const agora = new Date().toISOString();
    // Os erros dos códigos da última hora somam: pedir outro código não zera a conta do e-mail.
    if (tentativasRecentes(registros, email, agora) >= LIMITE_TENTATIVAS_POR_EMAIL) {
      return { ok: false, error: 'Muitas tentativas para este e-mail. Tente de novo em alguns minutos.' };
    }
    const espera = segundosParaReenvio(registros, email, agora);
    if (espera > 0) {
      return { ok: false, error: `Aguarde ${espera} segundos para pedir um novo código.`, reenvioEmSegundos: espera };
    }
    const codigo = gerarCodigo((max) => randomInt(max));
    const verificacaoId = randomUUID();
    s.emailVerifications = [
      ...encerrarCodigosAtivos(registros, email, agora),
      {
        id: verificacaoId,
        email,
        name: '',
        finalidade: 'recuperacao',
        codeHash: hashCodigo(codigo, secret),
        createdAt: agora,
        expiresAt: calcularExpiracao(agora),
        attempts: 0,
      },
    ];
    return { ok: true, verificacaoId, email, reenvioEmSegundos: REENVIO_INTERVALO_MS / 1000, codigoSimulado: codigo };
  });
}

/** Reenvia pelo mesmo pedido. Só depois do intervalo; o código anterior deixa de valer. */
export async function reenviarCodigoRecuperacao(verificacaoId: string, env: NodeJS.ProcessEnv = process.env): Promise<EmissaoCodigo> {
  const registro = await read((s) =>
    (s.emailVerifications ?? []).find((r) => r.id === verificacaoId && r.finalidade === 'recuperacao'),
  );
  if (!registro || registro.usedAt) {
    return { ok: false, error: 'Este código não vale mais. Informe o e-mail de novo para receber outro.' };
  }
  return emitirCodigoRecuperacao(registro.email, env);
}

/**
 * Confere o código e grava a nova senha. Acerto vale uma única vez: troca a senha e encerra as sessões abertas
 * da conta, para que ninguém continue dentro dela com a senha antiga.
 */
export async function redefinirSenhaComCodigo(
  verificacaoId: string,
  codigo: string,
  novaSenha: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RedefinicaoSenha> {
  const secret = resolveAuthSecret(env);
  return write((s): RedefinicaoSenha => {
    s.emailVerifications = s.emailVerifications ?? [];
    const registros = s.emailVerifications;
    const idx = registros.findIndex((r) => r.id === verificacaoId && r.finalidade === 'recuperacao');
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
    const user = s.users.find((u) => u.email === resultado.registro.email);
    // Código certo de um e-mail sem conta, ou de conta desativada: nada a redefinir. A mensagem não diz qual dos dois.
    if (!user || !isAccountActive(user)) {
      return { ok: false, error: 'Não foi possível criar uma nova senha para este e-mail. Fale com o atendimento.' };
    }
    user.passwordHash = hashPassword(novaSenha);
    revokeAllSessions(s.sessions ?? [], user.id, agora);
    s.audit.push({ at: agora, actor: user.name, area: 'conta', text: 'Senha redefinida com código enviado ao e-mail da conta.' });
    return { ok: true, userId: user.id, roles: user.roles };
  });
}
