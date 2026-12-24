// Entrada da loja pública quando o envio de assets do wrangler não está disponível:
// o JS e o CSS de /_next/static vão embutidos no script (ver gerar-estaticos.mjs); as fotos e bandeiras de public/
// e as fontes do build vêm de um namespace do Workers KV, com a chave igual ao caminho público (ver subir-arquivos.mjs).
// O plano gratuito aceita no máximo 3 MiB de script comprimido; as fotos somam cerca de 8 MB e as fontes 0,35 MB.
import openNext from '../../.open-next/worker.js';
import { ESTATICOS } from '../../.open-next/estaticos.mjs';
import { PREFIXOS_KV, PREFIXOS_KV_DO_BUILD } from './prefixos.mjs';

// O Workers exige que as classes de Durable Object sejam exportadas pelo módulo principal.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from '../../.open-next/worker.js';

const decodificados = new Map();

const TIPOS_DO_KV = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
};

function caminhoDe(url) {
  try {
    return decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
}

function respostaEstatica(metodo, caminho) {
  const item = ESTATICOS.get(caminho);
  if (!item) return null;
  let corpo = decodificados.get(caminho);
  if (corpo === undefined) {
    corpo = item.base64 ? Uint8Array.from(atob(item.corpo), (c) => c.charCodeAt(0)) : item.corpo;
    decodificados.set(caminho, corpo);
  }
  return new Response(metodo === 'HEAD' ? null : corpo, {
    headers: {
      'content-type': item.tipo,
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}

/** Fotografia, bandeira ou fonte guardada no KV. Devolve null quando o caminho não é desse tipo. */
async function respostaDoKv(request, env, ctx, caminho) {
  // O nome da fonte leva a marca do conteúdo: pode ficar um ano no navegador, como o resto de /_next/static.
  const doBuild = PREFIXOS_KV_DO_BUILD.some((p) => caminho.startsWith(p));
  if (!doBuild && !PREFIXOS_KV.some((p) => caminho.startsWith(p))) return null;
  const ext = caminho.slice(caminho.lastIndexOf('.')).toLowerCase();
  const tipo = TIPOS_DO_KV[ext];
  if (!tipo || caminho.includes('..') || !env.ARQUIVOS) return new Response('Not Found', { status: 404 });

  // Cache da borda: a mesma foto não volta ao KV a cada visita.
  const chaveCache = new Request(new URL(caminho, request.url).toString(), { method: 'GET' });
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  if (cache) {
    const guardada = await cache.match(chaveCache);
    if (guardada) return request.method === 'HEAD' ? new Response(null, guardada) : guardada;
  }

  const dados = await env.ARQUIVOS.get(caminho, { type: 'arrayBuffer', cacheTtl: 3600 });
  if (!dados) return new Response('Not Found', { status: 404, headers: { 'cache-control': 'no-store' } });

  const resposta = new Response(dados, {
    headers: {
      'content-type': tipo,
      'content-length': String(dados.byteLength),
      // Fotos e bandeiras não levam marca de versão no nome: um dia no navegador, uma semana servindo o antigo
      // enquanto revalida.
      'cache-control': doBuild
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400, stale-while-revalidate=604800',
      'x-content-type-options': 'nosniff',
    },
  });
  if (cache) ctx.waitUntil(cache.put(chaveCache, resposta.clone()));
  return request.method === 'HEAD' ? new Response(null, resposta) : resposta;
}

// Substitui o binding ASSETS, que o OpenNext consulta para arquivos estáticos.
const assetsLocais = {
  fetch(entrada) {
    const url = typeof entrada === 'string' ? entrada : entrada.url;
    const caminho = caminhoDe(url);
    const resposta = caminho ? respostaEstatica('GET', caminho) : null;
    return Promise.resolve(resposta || new Response('Not Found', { status: 404 }));
  },
};

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'GET' || request.method === 'HEAD') {
      const caminho = caminhoDe(request.url);
      if (caminho) {
        const estatica = respostaEstatica(request.method, caminho);
        if (estatica) return estatica;
        const doKv = await respostaDoKv(request, env, ctx, caminho);
        if (doKv) return doKv;
      }
    }
    return openNext.fetch(request, { ...env, ASSETS: assetsLocais }, ctx);
  },
};
