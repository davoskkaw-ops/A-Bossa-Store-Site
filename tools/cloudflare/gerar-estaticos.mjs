// Gera .open-next/estaticos.mjs com os arquivos de .open-next/assets/_next/static, para embuti-los no Worker.
// As fontes (/_next/static/media) ficam fora: vão para o KV com as fotos (ver prefixos.mjs).
// Uso: node tools/cloudflare/gerar-estaticos.mjs (depois de `npm run cf:build`). Ver docs/CLOUDFLARE.md.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREFIXOS_KV, PREFIXOS_KV_DO_BUILD } from './prefixos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORIGEM = join(RAIZ, '.open-next', 'assets');
const DESTINO = join(RAIZ, '.open-next', 'estaticos.mjs');

function listar(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...listar(caminho));
    else saida.push(caminho);
  }
  return saida;
}

const TIPOS = {
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};

const linhas = [];
const semDestino = [];
let noKv = 0;
let doBuildNoKv = 0;
for (const arq of listar(ORIGEM).sort()) {
  const rel = '/' + relative(ORIGEM, arq).split(sep).join('/');
  if (PREFIXOS_KV.some((p) => rel.startsWith(p))) {
    noKv += 1;
    continue;
  }
  if (rel === '/BUILD_ID') continue;
  if (!rel.startsWith('/_next/static/')) {
    semDestino.push(rel);
    continue;
  }
  if (PREFIXOS_KV_DO_BUILD.some((p) => rel.startsWith(p))) {
    doBuildNoKv += 1;
    continue;
  }
  const ext = rel.slice(rel.lastIndexOf('.'));
  const tipo = TIPOS[ext];
  if (!tipo) throw new Error('tipo inesperado em /_next/static: ' + rel);
  const bytes = readFileSync(arq);
  const base64 = ext === '.woff2';
  const corpo = base64 ? bytes.toString('base64') : bytes.toString('utf8');
  if (!base64 && Buffer.byteLength(corpo, 'utf8') !== bytes.length) throw new Error('texto não é UTF-8: ' + rel);
  linhas.push(`  [${JSON.stringify(rel)}, { tipo: ${JSON.stringify(tipo)}, base64: ${base64}, corpo: ${JSON.stringify(corpo)} }],`);
}

if (semDestino.length) {
  // Um arquivo de public/ fora das pastas do KV não seria servido por ninguém depois da publicação.
  console.error('Arquivos sem destino na publicação (inclua a pasta em tools/cloudflare/prefixos.mjs):');
  for (const rel of semDestino) console.error('  ' + rel);
  process.exit(1);
}

writeFileSync(DESTINO, `// Gerado a partir de .open-next/assets. Não editar à mão.\nexport const ESTATICOS = new Map([\n${linhas.join('\n')}\n]);\n`);
console.log(`${linhas.length} arquivos embutidos em .open-next/estaticos.mjs; ficam para o KV ${noKv} arquivos de public/ e ${doBuildNoKv} fontes do build`);
