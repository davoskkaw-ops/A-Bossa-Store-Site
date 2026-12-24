// Envia as pastas de public/ servidas pelo KV (fotos e bandeiras) para o namespace, com a chave igual ao caminho público.
// Uso: node tools/cloudflare/subir-arquivos.mjs                           só lista o que seria enviado
//      node tools/cloudflare/subir-arquivos.mjs --arquivo <saida.json>    gera o arquivo para `wrangler kv bulk put --local`
//      node tools/cloudflare/subir-arquivos.mjs <namespace_id>            envia para a Cloudflare
// O envio lê CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN do ambiente e nunca imprime o token.
// Enviar arquivos para a conta é publicação: só com autorização expressa de Davi.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREFIXOS_KV } from './prefixos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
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

const arquivos = PREFIXOS_KV.flatMap((p) => listar(join(RAIZ, p))).sort();
const pares = arquivos.map((arq) => ({
  key: '/' + relative(RAIZ, arq).split(sep).join('/'),
  bytes: readFileSync(arq),
}));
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
