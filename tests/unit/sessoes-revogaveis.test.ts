import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createSessionToken, readSessionToken } from '@/lib/auth/session-token';
import {
  CLIENT_SESSION_TTL_SECONDS,
  INTERNAL_SESSION_TTL_SECONDS,
  isAccountActive,
  isSessionActive,
  listActiveSessions,
  openSession,
  revokeAllSessions,
  revokeSession,
  sessionTtlSeconds,
} from '@/lib/domain/sessions';
import type { SessionRecord } from '@/lib/data/types';

const SECRET = 'segredo-de-teste-com-mais-de-trinta-e-dois-caracteres';
const T0 = '2026-12-23T10:00:00.000Z';
const T1 = '2026-12-23T11:00:00.000Z';

function fresh(): SessionRecord[] {
  const list: SessionRecord[] = [];
  openSession(list, 'sess-a', 'u-ana', T0);
  openSession(list, 'sess-b', 'u-ana', T1);
  openSession(list, 'sess-c', 'u-bia', T0);
  return list;
}

describe('sessões revogáveis: domínio', () => {
  it('sessão aberta vale para o próprio usuário e não vale para outro', () => {
    const list = fresh();
    expect(isSessionActive(list, 'sess-a', 'u-ana')).toBe(true);
    expect(isSessionActive(list, 'sess-a', 'u-bia')).toBe(false);
    expect(isSessionActive(list, 'sess-inexistente', 'u-ana')).toBe(false);
  });

  it('encerrar uma sessão derruba só ela', () => {
    const list = fresh();
    expect(revokeSession(list, 'sess-a', 'u-ana', T1)).toBe(true);
    expect(isSessionActive(list, 'sess-a', 'u-ana')).toBe(false);
    expect(isSessionActive(list, 'sess-b', 'u-ana')).toBe(true);
  });

  it('um usuário não consegue encerrar sessão de outra conta', () => {
    const list = fresh();
    expect(revokeSession(list, 'sess-c', 'u-ana', T1)).toBe(false);
    expect(isSessionActive(list, 'sess-c', 'u-bia')).toBe(true);
  });

  it('encerrar já encerrada não faz nada', () => {
    const list = fresh();
    revokeSession(list, 'sess-a', 'u-ana', T1);
    expect(revokeSession(list, 'sess-a', 'u-ana', T1)).toBe(false);
  });

  it('encerrar todas derruba as sessões do usuário e preserva as de outras contas', () => {
    const list = fresh();
    expect(revokeAllSessions(list, 'u-ana', T1)).toBe(2);
    expect(isSessionActive(list, 'sess-a', 'u-ana')).toBe(false);
    expect(isSessionActive(list, 'sess-b', 'u-ana')).toBe(false);
    expect(isSessionActive(list, 'sess-c', 'u-bia')).toBe(true);
    expect(list).toHaveLength(3);
  });

  it('lista só as sessões abertas, da mais recente para a mais antiga', () => {
    const list = fresh();
    revokeSession(list, 'sess-a', 'u-ana', T1);
    openSession(list, 'sess-d', 'u-ana', '2026-12-23T12:00:00.000Z');
    expect(listActiveSessions(list, 'u-ana').map((s) => s.id)).toEqual(['sess-d', 'sess-b']);
  });

  it('conta desativada não tem acesso, mas o registro continua existindo', () => {
    expect(isAccountActive({})).toBe(true);
    expect(isAccountActive({ disabledAt: T0 })).toBe(false);
  });
});

describe('sessões revogáveis: validade por papel', () => {
  it('papéis internos têm validade curta; cliente mantém a validade longa', () => {
    expect(sessionTtlSeconds(['gestao'])).toBe(INTERNAL_SESSION_TTL_SECONDS);
    expect(sessionTtlSeconds(['expedicao'])).toBe(INTERNAL_SESSION_TTL_SECONDS);
    expect(sessionTtlSeconds(['estudio', 'cliente'])).toBe(INTERNAL_SESSION_TTL_SECONDS);
    expect(sessionTtlSeconds(['cliente'])).toBe(CLIENT_SESSION_TTL_SECONDS);
    expect(INTERNAL_SESSION_TTL_SECONDS).toBeLessThan(CLIENT_SESSION_TTL_SECONDS);
  });

  it('token com validade interna expira antes do prazo do cliente', () => {
    const now = 1_800_000_000;
    const ttl = sessionTtlSeconds(['gestao']);
    const token = createSessionToken({ uid: 'u-gestao', roles: ['gestao'], sid: 'sess-g' }, SECRET, now, ttl);
    expect(readSessionToken(token, SECRET, now + ttl - 1)?.sid).toBe('sess-g');
    expect(readSessionToken(token, SECRET, now + ttl + 1)).toBeNull();
  });

  it('o token leva o sid e não vale sem ele, mesmo com assinatura correta', () => {
    const now = 1_800_000_000;
    const token = createSessionToken({ uid: 'u1', roles: ['cliente'], sid: 'sess-1' }, SECRET, now);
    expect(readSessionToken(token, SECRET, now)?.sid).toBe('sess-1');
    const encoded = Buffer.from(JSON.stringify({ uid: 'u1', roles: ['cliente'], exp: now + 60 })).toString('base64url');
    const sig = createHmac('sha256', SECRET).update(encoded).digest('base64url');
    expect(readSessionToken(`${encoded}.${sig}`, SECRET, now)).toBeNull();
  });
});
