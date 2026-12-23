// Gate de acesso da prévia no Cloudflare Workers.
// Todo request (páginas, rotas de API e arquivos estáticos) passa por Basic Auth antes de chegar ao app.
// O Worker gerado pelo OpenNext (.open-next/worker.js) só é chamado depois da checagem.
// Sem BASIC_AUTH_USER, BASIC_AUTH_PASSWORD ou AUTH_SECRET, responde 503 a tudo e não serve o app.

// @ts-expect-error: arquivo gerado pelo build do OpenNext (`npm run cf:build`), sem declaração de tipos.
import openNext, { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from '../.open-next/worker.js';

// O Workers exige que as classes de Durable Object sejam exportadas pelo módulo principal.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge };

export interface GateEnv {
  BASIC_AUTH_USER?: string;
  BASIC_AUTH_PASSWORD?: string;
  AUTH_SECRET?: string;
  ASSETS?: unknown;
  [binding: string]: unknown;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface OpenNextWorker {
  fetch(request: Request, env: GateEnv, ctx: ExecutionContextLike): Promise<Response>;
}

const REALM = 'Basic realm="Bossa previa"';
const ROBOTS = 'noindex, nofollow';
const encoder = new TextEncoder();

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

// Compara dois digests de mesmo tamanho sem sair cedo ao primeiro byte diferente.
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Os dois lados viram SHA-256 antes da comparação: o tamanho do segredo não aparece no tempo de resposta.
async function sameSecret(received: string, expected: string): Promise<boolean> {
  return sameBytes(await sha256(received), await sha256(expected));
}

function decodeBasicCredentials(header: string | null): [string, string] | null {
  if (!header || !/^Basic\s+/i.test(header)) return null;
  try {
    const raw = atob(header.replace(/^Basic\s+/i, '').trim());
    const text = new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
    const separator = text.indexOf(':');
    if (separator < 0) return null;
    return [text.slice(0, separator), text.slice(separator + 1)];
  } catch {
    return null;
  }
}

function gateResponse(status: number, body: string, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': ROBOTS,
      ...extra,
    },
  });
}

export default {
  async fetch(request: Request, env: GateEnv, ctx: ExecutionContextLike): Promise<Response> {
    const user = env.BASIC_AUTH_USER;
    const password = env.BASIC_AUTH_PASSWORD;
    // AUTH_SECRET também é obrigatório: sem ele, o app assina sessões com um segredo público da prévia.
    if (!user || !password || !env.AUTH_SECRET) {
      return gateResponse(503, 'Prévia indisponível: configuração de acesso incompleta.');
    }

    const credentials = decodeBasicCredentials(request.headers.get('Authorization'));
    let allowed = false;
    if (credentials) {
      const [receivedUser, receivedPassword] = credentials;
      // Avalia os dois antes do &&, para não revelar qual deles estava errado.
      const userOk = await sameSecret(receivedUser, user);
      const passwordOk = await sameSecret(receivedPassword, password);
      allowed = userOk && passwordOk;
    }
    if (!allowed) {
      return gateResponse(401, 'Autenticação necessária.', { 'WWW-Authenticate': REALM });
    }

    return (openNext as OpenNextWorker).fetch(request, env, ctx);
  },
};
