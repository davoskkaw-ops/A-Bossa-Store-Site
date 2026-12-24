// Sessão do servidor: lê o cookie, confere a assinatura, confere se a sessão não foi revogada e carrega a conta.
// Usado por layouts, páginas e ações. Revogar uma sessão vale na próxima requisição, sem esperar a validade.
import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { newId, read, write } from '@/lib/data/repository';
import type { Role } from '@/lib/data/types';
import { findActiveSession, isAccountActive, openSession, revokeSession, sessionTtlSeconds } from '@/lib/domain/sessions';
import { pendenciaDeAcesso, type PendenciaDeAcesso } from '@/lib/services/acesso';
import { CABECALHO_DO_ENDERECO, safeNext } from './safe-next';
import { readSessionToken, resolveAuthSecret, type SessionPayload, createSessionToken } from './session-token';

export const SESSION_COOKIE = 'bossa_session';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  roles: Role[];
  /** Id desta sessão, usado para encerrá-la. */
  sessionId: string;
  /** Conta interna sem a verificação em duas etapas nesta sessão: `roles` vem sem os papéis internos. */
  pendencia: PendenciaDeAcesso | null;
}

async function currentPayload(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return readSessionToken(token, resolveAuthSecret(process.env), Math.floor(Date.now() / 1000));
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const payload = await currentPayload();
  if (!payload) return null;
  return read((s) => {
    const user = s.users.find((u) => u.id === payload.uid);
    if (!user || !isAccountActive(user)) return null;
    const sessao = findActiveSession(s.sessions ?? [], payload.sid, user.id);
    if (!sessao) return null;
    const pendencia = pendenciaDeAcesso(user, sessao);
    // Os papéis valem como estão na conta agora, não como estavam quando o cookie foi emitido. Sem a verificação
    // devida, os internos ficam de fora: toda guarda, de página, ação ou arquivo, recusa sem precisar saber disso.
    const roles = pendencia ? user.roles.filter((r) => r === 'cliente') : user.roles;
    return { id: user.id, name: user.name, email: user.email, roles, sessionId: payload.sid, pendencia };
  });
}

export async function requireUser(next = '/conta'): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  return user;
}

/** Endereço que a pessoa pediu, para voltar a ele depois de entrar. */
export async function enderecoPedido(padrao: string): Promise<string> {
  const pedido = (await headers()).get(CABECALHO_DO_ENDERECO);
  return pedido ? safeNext(pedido) : padrao;
}

/** Conta interna sem a verificação devida vai resolvê-la e volta para onde ia. Sem pendência, não faz nada. */
export async function resolverPendencia(user: SessionUser, next: string): Promise<void> {
  if (!user.pendencia) return;
  const destino = user.pendencia === 'ligar' ? '/verificacao' : '/entrar';
  redirect(`${destino}?next=${encodeURIComponent(await enderecoPedido(next))}`);
}

/** Só entra quem tem um dos papéis. Quem não tem papel é mandado para a entrada, sem revelar o painel. */
export async function requireRole(allowed: Role[], next: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(await enderecoPedido(next))}`);
  await resolverPendencia(user, next);
  if (!user.roles.some((r) => allowed.includes(r))) redirect('/');
  return user;
}

/**
 * Abre uma sessão no servidor e grava o cookie com o sid. Validade menor para papéis internos.
 * `verificada` só é true depois do segundo passo da entrada.
 */
export async function writeSessionCookie(userId: string, roles: Role[], verificada = false): Promise<void> {
  const nowIso = new Date().toISOString();
  const sid = newId('sess');
  await write((s) => {
    s.sessions = s.sessions ?? [];
    const sessao = openSession(s.sessions, sid, userId, nowIso);
    if (verificada) sessao.verifiedAt = nowIso;
  });
  const ttl = sessionTtlSeconds(roles);
  const token = createSessionToken({ uid: userId, roles, sid }, resolveAuthSecret(process.env), Math.floor(Date.now() / 1000), ttl);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ttl,
  });
}

/** Encerra a sessão deste navegador no servidor e apaga o cookie. Sem sessão válida, só apaga o cookie. */
export async function endCurrentSession(): Promise<void> {
  const payload = await currentPayload();
  if (payload) {
    const nowIso = new Date().toISOString();
    await write((s) => {
      if (s.sessions) revokeSession(s.sessions, payload.sid, payload.uid, nowIso);
    });
  }
  await clearSessionCookie();
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
