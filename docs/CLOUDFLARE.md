# Prévia na Cloudflare Workers

Esta página explica como gerar, rodar e (depois de aprovado) publicar a prévia da loja no Cloudflare Workers, usando o adaptador OpenNext (`@opennextjs/cloudflare`).

Estado atual (2026-12-24): a loja de demonstração foi publicada em 2026-12-23 no Worker `bossa-site`, no plano gratuito, ligado a abossastore.com.br, na versão do commit `ad07b3e`. A versão refeita (commit `3f6934a` em diante) **ainda não foi publicada**: depende de autorização expressa de Davi. O caminho usado para a loja pública está na seção "Loja pública com as fotos no KV". O gate com Basic Auth (`src/worker.ts`, Worker `bossa-previa`) continua descrito abaixo como opção para uma prévia fechada.

## Arquivos envolvidos

- `src/worker.ts`: gate de acesso (Basic Auth). É o `main` do Worker.
- `wrangler.jsonc`: nome `bossa-previa`, assets, variáveis não secretas.
- `open-next.config.ts`: configuração mínima do adaptador (sem cache R2/KV e sem fila).
- `package.json`: scripts `cf:build` e `cf:preview`. Os scripts existentes não mudaram.

## Pré-requisitos

- Node 22.19 ou superior (exigido pelo `wrangler` 4.x).
- `npm install` na raiz do projeto.

## Gerar o build

```bash
npm run cf:build
```

O comando roda `BOSSA_PREVIEW=1 opennextjs-cloudflare build`. Ele gera `.open-next/worker.js` (Worker do OpenNext) e `.open-next/assets/` (arquivos estáticos). O `.open-next/` é local e não deve ir para o Git.

## Rodar localmente

1. Gere o build com `npm run cf:build`.
2. Informe os três segredos no próprio terminal, sem gravar em arquivo:

   ```bash
   read -r -p "Usuário da prévia: " BASIC_AUTH_USER
   read -r -s -p "Senha da prévia: " BASIC_AUTH_PASSWORD; echo
   read -r -s -p "AUTH_SECRET: " AUTH_SECRET; echo
   npm run cf:preview -- \
     --var "BASIC_AUTH_USER:$BASIC_AUTH_USER" \
     --var "BASIC_AUTH_PASSWORD:$BASIC_AUTH_PASSWORD" \
     --var "AUTH_SECRET:$AUTH_SECRET"
   ```

3. Abra `http://localhost:8787` e informe usuário e senha quando o navegador pedir.

Os valores passados em `--var` ficam visíveis na lista de processos da máquina. Use isso só em máquina de confiança. Não crie `.dev.vars` dentro do projeto: esse arquivo não está no `.gitignore`.

Sem `BASIC_AUTH_USER`, `BASIC_AUTH_PASSWORD` ou `AUTH_SECRET`, o gate responde 503 a tudo e o app não roda.

## Segredos obrigatórios

| Nome | Para que serve |
| --- | --- |
| `BASIC_AUTH_USER` | Usuário do Basic Auth da prévia |
| `BASIC_AUTH_PASSWORD` | Senha do Basic Auth da prévia |
| `AUTH_SECRET` | Segredo que assina as sessões. Use 32 caracteres ou mais |

São Secrets do Worker. Nunca coloque esses valores em `vars` do `wrangler.jsonc`, em arquivos do repositório, em documentação, em commit ou em log.

### Como gravar sem mostrar o valor

O `wrangler` pede o valor com a entrada mascarada, sem exibi-lo e sem gravá-lo no histórico do shell:

```bash
npx wrangler secret put BASIC_AUTH_USER
npx wrangler secret put BASIC_AUTH_PASSWORD
```

Para o `AUTH_SECRET`, gere o valor e envie direto pelo pipe. Nada é impresso:

```bash
openssl rand -base64 48 | npx wrangler secret put AUTH_SECRET
```

Para conferir, use `npx wrangler secret list`. Ele mostra só os nomes. Não passe valores como argumento do comando.

Antes de rodar `wrangler secret put`, o `wrangler` precisa estar autenticado na conta (`npx wrangler login`, ou um token em variável de ambiente que não seja impresso). Se o comando disser que o Worker não existe, faça a primeira publicação e repita a gravação. Esses passos só valem depois da aprovação para publicar.

## Comportamento do gate (`src/worker.ts`)

- Toda requisição passa pelo gate: páginas, rotas de API e arquivos estáticos (`run_worker_first` está ligado).
- Credencial errada ou ausente: **401** com `WWW-Authenticate: Basic realm="Bossa previa"`.
- Falta algum dos três segredos: **503** para qualquer requisição, sem servir o app.
- Respostas do gate levam `X-Robots-Tag: noindex, nofollow`.
- A comparação de credenciais é em tempo constante (SHA-256 dos dois lados e comparação byte a byte).
- `AUTH_SECRET` também entra na checagem de 503. Sem ele, `lib/auth/session-token.ts` usa um segredo público da prévia para assinar sessões.

## Variáveis não secretas (`wrangler.jsonc`)

- `BOSSA_PREVIEW=1`: usa a persistência em memória, com dados de demonstração. Os dados reiniciam quando a instância reinicia.
- `BOSSA_CONTAS_DEMO=0`: desliga as contas de demonstração (`lib/data/seed.ts`). Sem a variável, as contas ficam ligadas com a senha fixa de desenvolvimento, que é o padrão local. No link de teste, o valor é `0`: nenhuma conta demo existe e nenhum cliente seed aceita essa senha. Quem cadastrar uma conta nova pela tela de cadastro continua podendo entrar.
- `BOSSA_PREVIEW_MOSTRAR_CODIGO=1`: a tela de cadastro mostra o código de verificação. Só faz sentido atrás do gate. Remova antes de qualquer uso público.
- `PUBLISH_ENABLED=false` e `ADS_ENABLED=false`: mantêm publicação e anúncios desligados.

## Limite do plano gratuito

**Atenção: o plano Workers Free permite 10 ms de CPU por requisição.** Páginas renderizadas no servidor (Next.js) costumam passar desse limite. Por isso, na prática, uma loja como esta normalmente precisa do **Workers Paid**. Antes de publicar, confirme o plano da conta e meça o tempo de CPU da prévia.

Além disso, como `run_worker_first` está ligado, cada arquivo estático também passa pelo Worker e conta como requisição.

## Publicar (ainda não executado)

Depois da aprovação, o caminho previsto é:

```bash
npm run cf:build
npx wrangler deploy
```

Esses comandos não foram rodados. Para rodar daqui, o ambiente precisa liberar `api.cloudflare.com` e o `wrangler` precisa de um token de API da Cloudflare com permissão de Workers. Depois de publicar, confirme que a URL `workers.dev` pede credenciais e que o status sem credenciais é 401.

## Loja pública com as fotos no KV (`wrangler.kv.jsonc`)

O envio de assets do `wrangler` não funcionou a partir do ambiente em que a loja foi construída. Por isso a loja pública (Worker `bossa-site`) é montada de outro jeito:

- o JS e o CSS de `/_next/static` vão embutidos no script do Worker, gerados por `tools/cloudflare/gerar-estaticos.mjs`;
- as fotos e as bandeiras de `public/` e as fontes do build (`/_next/static/media`) ficam em um namespace do Workers KV, com a chave igual ao caminho público, enviadas por `tools/cloudflare/subir-arquivos.mjs`. O plano gratuito aceita no máximo 3 MiB de script comprimido; as fotos somam cerca de 8 MB e as fontes, que já são comprimidas, custavam 345 KiB desse limite quando iam embutidas;
- `tools/cloudflare/entrada-kv.mjs` é o `main`: responde os estáticos embutidos, busca fotos, bandeiras e fontes no KV (com cache da borda) e passa o resto ao Worker do OpenNext;
- `tools/cloudflare/prefixos.mjs` lista as pastas de `public/` e a pasta do build que vão para o KV. Um arquivo de `public/` fora dessas pastas faz o gerador parar com erro, para não ficar sem destino.

As variáveis são as mesmas de `wrangler.publico.jsonc`: contas de demonstração e código na tela desligados.

Montar o pacote e conferir o tamanho, sem enviar nada:

```bash
npm run cf:build
node tools/cloudflare/gerar-estaticos.mjs
npx wrangler deploy --dry-run --outdir .open-next/dry --config wrangler.kv.jsonc
```

Testar localmente, sem conta e sem envio:

```bash
node tools/cloudflare/subir-arquivos.mjs --arquivo .open-next/kv-local.json
npx wrangler kv bulk put .open-next/kv-local.json --binding ARQUIVOS --local --config wrangler.kv.jsonc
npx wrangler dev --config wrangler.kv.jsonc
```

Publicar (só com autorização expressa de Davi):

1. Criar o namespace KV na conta e colocar o id em `wrangler.kv.jsonc`, no lugar do marcador.
2. Enviar os arquivos: `node tools/cloudflare/subir-arquivos.mjs <namespace_id>`, com `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` no ambiente. O envio precisa do build pronto (`npm run cf:build`), porque as fontes saem dele, e tem de ser repetido a cada publicação em que as fontes mudarem: sem elas no KV a loja cai na fonte reserva do navegador.
3. Publicar: `npx wrangler deploy --config wrangler.kv.jsonc`.
4. Conferir no endereço publicado: a home com as fotos, uma fonte de `/_next/static/media` respondendo 200, a sacola, a recusa das contas de demonstração e a página 404.

Medido em 2026-12-24 no commit `3f6934a`: 128 arquivos embutidos, 100 arquivos para o KV (8,08 MB) e script com 2.495 KiB comprimido, abaixo do limite de 3.072 KiB. No teste local as fotos e as bandeiras vieram do KV, a sacola funcionou, as contas de demonstração foram recusadas, as áreas restritas levaram à tela de entrada e a página inexistente respondeu 404. O envio real para a conta não foi feito.

Medido de novo em 2026-12-24 no commit `dc25dad` (depois das duas rodadas de correção): com as fontes embutidas o script chegou a 2.767 KiB comprimido, a 305 KiB do limite. Com as 11 fontes no KV ficou em 2.421 KiB (149 arquivos embutidos, 111 arquivos para o KV, 8,41 MB). No teste local (`wrangler dev` com o KV local) as 11 fontes vieram do KV idênticas às do build, com `font/woff2` e cache de um ano; JS, CSS, fotos e bandeiras continuaram respondendo. Meça de novo antes de cada publicação: se passar de 3.072 KiB, o próximo passo é levar também os arquivos de `/_next/static/chunks` para o KV (cerca de 460 KiB), sem contratar plano.

Medido de novo em 2026-12-24 no commit `926315b` (depois da terceira rodada de correção): script com 2.461 KiB comprimido, a 611 KiB do limite, com 150 arquivos embutidos e 111 arquivos para o KV (100 de `public/` e 11 fontes). Só a medição (`wrangler deploy --dry-run`); o teste local com `wrangler dev` não foi repetido neste commit.

## Limitações conhecidas

- Sem cache incremental (R2/KV) e sem fila: ISR e `revalidatePath` não guardam nada entre instâncias. As páginas dinâmicas são renderizadas a cada requisição.
- O webhook do Mercado Pago (`/api/pagamentos/webhook`) também fica atrás do Basic Auth. Com a prévia fechada, notificações reais não chegam. Isso precisa ser revisto antes de ligar pagamentos.
- `.open-next/` e `.wrangler/` são gerados localmente e estão no `.gitignore`.
