// Regras de sessão revogável. Funções puras sobre a lista de sessões: quem chama faz a escrita.
import type { Role, SessionRecord, UserAccount } from '@/lib/data/types';

export const CLIENT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
/** Papéis internos (gestão, expedição, estúdio) têm validade curta. */
export const INTERNAL_SESSION_TTL_SECONDS = 60 * 60 * 8;

const INTERNAL_ROLES: Role[] = ['gestao', 'expedicao', 'estudio'];

/** Conta da equipe: tem pelo menos um papel interno. */
export function isInternalAccount(roles: Role[]): boolean {
  return roles.some((r) => INTERNAL_ROLES.includes(r));
}

export function sessionTtlSeconds(roles: Role[]): number {
  return isInternalAccount(roles) ? INTERNAL_SESSION_TTL_SECONDS : CLIENT_SESSION_TTL_SECONDS;
}

export function isAccountActive(user: Pick<UserAccount, 'disabledAt'>): boolean {
  return !user.disabledAt;
}

/** Uma sessão vale se existe, é do mesmo usuário e não foi revogada. */
export function findActiveSession(sessions: SessionRecord[], sid: string, userId: string): SessionRecord | undefined {
  return sessions.find((s) => s.id === sid && s.userId === userId && !s.revokedAt);
}

export function isSessionActive(sessions: SessionRecord[], sid: string, userId: string): boolean {
  return !!findActiveSession(sessions, sid, userId);
}

export function openSession(sessions: SessionRecord[], id: string, userId: string, nowIso: string): SessionRecord {
  const record: SessionRecord = { id, userId, createdAt: nowIso };
  sessions.push(record);
  return record;
}

/** Revoga uma sessão do próprio usuário. Não revoga sessão de outra conta. Retorna true se revogou. */
export function revokeSession(sessions: SessionRecord[], sid: string, userId: string, nowIso: string): boolean {
  const target = findActiveSession(sessions, sid, userId);
  if (!target) return false;
  target.revokedAt = nowIso;
  return true;
}

/** Revoga todas as sessões ativas do usuário, menos a indicada em `exceptSid`. Retorna quantas foram encerradas. */
export function revokeAllSessions(sessions: SessionRecord[], userId: string, nowIso: string, exceptSid?: string): number {
  let count = 0;
  for (const s of sessions) {
    if (s.userId === userId && !s.revokedAt && s.id !== exceptSid) {
      s.revokedAt = nowIso;
      count++;
    }
  }
  return count;
}

/** Sessões ainda abertas do usuário, da mais recente para a mais antiga. */
export function listActiveSessions(sessions: SessionRecord[], userId: string): SessionRecord[] {
  return sessions
    .filter((s) => s.userId === userId && !s.revokedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Sessões da conta que ainda valem: nem encerradas, nem vencidas pelo prazo do papel. */
export function sessoesVigentes(sessions: SessionRecord[], user: Pick<UserAccount, 'id' | 'roles'>, agora: Date): SessionRecord[] {
  const desde = agora.getTime() - sessionTtlSeconds(user.roles) * 1000;
  return listActiveSessions(sessions, user.id).filter((s) => Date.parse(s.createdAt) > desde);
}
