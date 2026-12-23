// Token de sessão assinado com HMAC-SHA256. Puro: não lê cookies. Quem chama decide onde guardar.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Role } from '@/lib/data/types';
import { CLIENT_SESSION_TTL_SECONDS } from '@/lib/domain/sessions';

export interface SessionPayload {
  uid: string;
  roles: Role[];
  /** Id da sessão guardada no servidor. Sem ele, o token não vale: quem revoga a sessão o derruba. */
  sid: string;
  /** Expiração em segundos desde a época. */
  exp: number;
}

export const SESSION_TTL_SECONDS = CLIENT_SESSION_TTL_SECONDS;

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function createSessionToken(
  payload: Omit<SessionPayload, 'exp'>,
  secret: string,
  nowSeconds: number,
  ttlSeconds: number = SESSION_TTL_SECONDS,
): string {
  const body: SessionPayload = { ...payload, exp: nowSeconds + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  return `${encoded}.${sign(encoded, secret)}`;
}

export function readSessionToken(token: string, secret: string, nowSeconds: number): SessionPayload | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const expected = Buffer.from(sign(encoded, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof payload.exp !== 'number' || payload.exp < nowSeconds) return null;
    if (!Array.isArray(payload.roles) || typeof payload.uid !== 'string') return null;
    if (typeof payload.sid !== 'string' || payload.sid.length === 0) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Em produção o segredo é obrigatório. Em desenvolvimento, usa um valor fixo e avisa. */
export function resolveAuthSecret(env: NodeJS.ProcessEnv): string {
  const secret = env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (env.NODE_ENV === 'production' && !env.BOSSA_PREVIEW) {
    throw new Error('AUTH_SECRET com pelo menos 32 caracteres é obrigatório em produção.');
  }
  return 'dev-only-secret-do-not-use-in-production-0123456789';
}
