'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { read, write } from '@/lib/data/repository';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { clearSessionCookie, endCurrentSession, getSessionUser, writeSessionCookie } from '@/lib/auth/session';
import { isAccountActive, revokeAllSessions, revokeSession } from '@/lib/domain/sessions';
import { checkPasswordPolicy, isValidEmail, normalizeEmail, requireText } from '@/lib/domain/validation';
import { newId } from '@/lib/data/repository';
import { safeNext } from '@/lib/auth/safe-next';

export interface AuthState {
  error?: string;
  fields?: Record<string, string>;
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const password = String(formData.get('password') ?? '');
  if (!isValidEmail(email)) return { error: 'Informe um e-mail válido.', fields: { email } };
  if (!password) return { error: 'Informe sua senha.', fields: { email } };

  const user = await read((s) => s.users.find((u) => u.email === email));
  // Mensagem genérica: não revela se o e-mail existe.
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { error: 'E-mail ou senha incorretos.', fields: { email } };
  }
  if (!isAccountActive(user)) {
    return { error: 'Esta conta está desativada. Fale com a Bossa para reativá-la.', fields: { email } };
  }
  await writeSessionCookie(user.id, user.roles);
  redirect(safeNext(formData.get('next')));
}

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get('name') ?? '').trim();
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const password = String(formData.get('password') ?? '');
  const fields = { name, email };
  const nameError = requireText(name, 'Nome completo', 120);
  if (nameError) return { error: nameError, fields };
  if (!isValidEmail(email)) return { error: 'Informe um e-mail válido.', fields };
  const policy = checkPasswordPolicy(password);
  if (!policy.ok) return { error: policy.message, fields };

  const created = await write((s) => {
    if (s.users.some((u) => u.email === email)) return null;
    const id = newId('u');
    s.users.push({
      id,
      name,
      email,
      passwordHash: hashPassword(password),
      roles: ['cliente'],
      favorites: [],
      addresses: [],
      createdAt: new Date().toISOString(),
    });
    return id;
  });
  if (!created) return { error: 'Já existe uma conta com este e-mail. Entre para continuar.', fields };
  await writeSessionCookie(created, ['cliente']);
  redirect(safeNext(formData.get('next')));
}

/** Sai deste navegador: a sessão atual é revogada no servidor, não só o cookie apagado. */
export async function logoutAction(): Promise<void> {
  await endCurrentSession();
  redirect('/');
}

/** Encerra uma sessão da própria conta. Se for a deste navegador, sai também. */
export async function revokeSessionAction(sid: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Entre na sua conta para gerenciar sessões.' };
  if (typeof sid !== 'string' || sid.length === 0 || sid.length > 80) {
    return { ok: false, error: 'Sessão inválida.' };
  }
  if (sid === user.sessionId) {
    await endCurrentSession();
    redirect('/entrar');
  }
  const done = await write((s) => revokeSession(s.sessions ?? [], sid, user.id, new Date().toISOString()));
  if (!done) return { ok: false, error: 'Essa sessão já foi encerrada.' };
  revalidatePath('/conta/dados');
  return { ok: true };
}

/** Encerra todas as sessões da conta, inclusive a deste navegador. */
export async function revokeAllSessionsAction(): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect('/entrar?next=/conta/dados');
  await write((s) => {
    revokeAllSessions(s.sessions ?? [], user.id, new Date().toISOString());
  });
  await clearSessionCookie();
  redirect('/entrar');
}
