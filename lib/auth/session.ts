// Sessão do servidor: lê o cookie, confere a assinatura e carrega a conta. Usado por layouts e páginas.
import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { read } from '@/lib/data/repository';
import type { Role } from '@/lib/data/types';
import { readSessionToken, resolveAuthSecret, SESSION_TTL_SECONDS } from './session-token';

export const SESSION_COOKIE = 'bossa_session';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  roles: Role[];
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = readSessionToken(token, resolveAuthSecret(process.env), Math.floor(Date.now() / 1000));
  if (!payload) return null;
  const user = await read((s) => s.users.find((u) => u.id === payload.uid));
  if (!user) return null;
  // Os papéis valem como estão na conta agora, não como estavam quando o cookie foi emitido.
  return { id: user.id, name: user.name, email: user.email, roles: user.roles };
}

export async function requireUser(next = '/conta'): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  return user;
}

/** Só entra quem tem um dos papéis. Quem não tem papel é mandado para a entrada, sem revelar o painel. */
export async function requireRole(allowed: Role[], next: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  if (!user.roles.some((r) => allowed.includes(r))) redirect('/');
  return user;
}

export async function writeSessionCookie(userId: string, roles: Role[]): Promise<void> {
  const { createSessionToken } = await import('./session-token');
  const token = createSessionToken({ uid: userId, roles }, resolveAuthSecret(process.env), Math.floor(Date.now() / 1000));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
