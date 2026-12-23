// Entrada pública da loja no Cloudflare Workers (sem gate de acesso).
// Usada só depois da decisão de ir ao ar no domínio. O gate de prévia continua em src/worker.ts.
// Demonstração e códigos de teste ficam desligados por variável em wrangler.publico.jsonc.

// @ts-expect-error: arquivo gerado pelo build do OpenNext (`npm run cf:build`), sem declaração de tipos.
import openNext, { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from '../.open-next/worker.js';

// O Workers exige que as classes de Durable Object sejam exportadas pelo módulo principal.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge };

export default openNext;
