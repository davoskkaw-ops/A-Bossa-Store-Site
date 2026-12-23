import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Configuração mínima do adaptador OpenNext para Cloudflare Workers.
// Sem cache incremental (R2/KV) e sem fila: a prévia é renderizada sob demanda.
export default defineCloudflareConfig({});
