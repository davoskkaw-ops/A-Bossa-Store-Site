// Envia para o namespace o que a loja pública serve pelo KV, com a chave igual ao caminho público:
// as pastas de public/ (fotos e bandeiras) e as fontes do build (.open-next/assets/_next/static/media).
// Rode depois de `npm run cf:build`: sem o build as fontes não existem e o envio para.
// Uso: node tools/cloudflare/subir-arquivos.mjs                           só lista o que seria enviado
//      node tools/cloudflare/subir-arquivos.mjs --arquivo <saida.json>    gera o arquivo para `wrangler kv bulk put --local`
//      node tools/cloudflare/subir-arquivos.mjs <namespace_id>            envia para a Cloudflare
// O envio lê CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN do ambiente e nunca imprime o token.
// Enviar arquivos para a conta é publicação: só com autorização expressa de Davi.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREFIXOS_KV, PREFIXOS_KV_DO_BUILD } from './prefixos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const BUILD = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '.open-next', 'assets');
const [, , primeiro, segundo] = process.argv;

function listar(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...listar(caminho));
    else saida.push(caminho);
  }
  return saida;
}

const emPares = (raiz, arquivos) =>
  arquivos.map((arq) => ({ key: '/' + relative(raiz, arq).split(sep).join('/'), bytes: readFileSync(arq) }));

const dePublic = emPares(RAIZ, PREFIXOS_KV.flatMap((p) => listar(join(RAIZ, p))).sort());
const pastasDoBuild = PREFIXOS_KV_DO_BUILD.map((p) => join(BUILD, p));
const semBuild = pastasDoBuild.filter((p) => !existsSync(p));
if (semBuild.length) {
  // Sem as fontes no KV a loja publicada cairia na fonte reserva do navegador.
  console.error('Build não encontrado (rode `npm run cf:build` antes):');
  for (const p of semBuild) console.error('  ' + p);
  process.exit(1);
}
const doBuild = emPares(BUILD, pastasDoBuild.flatMap((p) => listar(p)).sort());
if (!doBuild.length) {
  console.error('Nenhuma fonte em ' + pastasDoBuild.join(', ') + ': confira o build antes de enviar.');
  process.exit(1);
}
const pares = [...dePublic, ...doBuild];
console.log(`de public/: ${dePublic.length}; fontes do build: ${doBuild.length}`);
const total = pares.reduce((s, p) => s + p.bytes.length, 0);
console.log(`${pares.length} arquivos, ${(total / 1048576).toFixed(2)} MB`);

const emBase64 = (p) => ({ key: p.key, value: p.bytes.toString('base64'), base64: true });

if (!primeiro) {
  for (const p of pares.slice(0, 5)) console.log('  ', p.key, p.bytes.length);
  console.log('  ... (simulação: nada foi enviado)');
  process.exit(0);
}

if (primeiro === '--arquivo') {
  if (!segundo) throw new Error('informe o caminho do arquivo de saída');
  writeFileSync(segundo, JSON.stringify(pares.map(emBase64)));
  console.log('arquivo gerado para o KV local:', segundo);
  process.exit(0);
}

const conta = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!conta || !token) throw new Error('defina CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no ambiente');

// Envio em lotes pela rota bulk (valor em base64). Cada lote fica bem abaixo do limite de 100 MB.
const LOTE_MAX = 6 * 1048576;
const lotes = [];
let lote = [];
let tamanho = 0;
for (const p of pares) {
  if (lote.length && tamanho + p.bytes.length > LOTE_MAX) {
    lotes.push(lote);
    lote = [];
    tamanho = 0;
  }
  lote.push(emBase64(p));
  tamanho += p.bytes.length;
}
if (lote.length) lotes.push(lote);

for (const [i, l] of lotes.entries()) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${conta}/storage/kv/namespaces/${primeiro}/bulk`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(l),
  });
  const j = await r.json().catch(() => ({}));
  console.log(`lote ${i + 1}/${lotes.length}: ${l.length} chaves, HTTP ${r.status}, sucesso=${j.success}`, j.errors?.length ? JSON.stringify(j.errors) : '');
  if (!r.ok || !j.success) process.exit(1);
}
console.log('envio concluído');
