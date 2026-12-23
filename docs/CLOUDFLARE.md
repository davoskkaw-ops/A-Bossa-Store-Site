# Prévia na Cloudflare Workers

Esta página explica como gerar, rodar e (depois de aprovado) publicar a prévia da loja no Cloudflare Workers, usando o adaptador OpenNext (`@opennextjs/cloudflare`).

Estado atual: o build sai sem erro, o gate está verificado localmente e as contas de demonstração ficam desligadas no link de teste (`BOSSA_CONTAS_DEMO=0`). **Nada foi publicado ainda.** O upload depende de o ambiente liberar `api.cloudflare.com` e de um token da Cloudflare (ver "Publicar"). Não há DNS envolvido: a prévia fica no endereço `workers.dev`.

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

## Limitações conhecidas

- Sem cache incremental (R2/KV) e sem fila: ISR e `revalidatePath` não guardam nada entre instâncias. As páginas dinâmicas são renderizadas a cada requisição.
- O webhook do Mercado Pago (`/api/pagamentos/webhook`) também fica atrás do Basic Auth. Com a prévia fechada, notificações reais não chegam. Isso precisa ser revisto antes de ligar pagamentos.
- `.open-next/` e `.wrangler/` são gerados localmente e estão no `.gitignore`.
