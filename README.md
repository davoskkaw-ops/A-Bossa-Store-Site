# Bossa · loja online

Site da Bossa: vitrine, compra, conta do cliente, painel de gestão (ADMIN 01), estúdio de conteúdo (ADMIN 02) e o assistente Bento.
Base do projeto: `docs/ESPECIFICACAO.md` (regras do Guia de criação de 24 páginas) e `docs/ARQUITETURA.md` (módulos e convenções).

## Estado atual
- Prévia navegável com dados fictícios. Produtos, preços, clientes e pedidos são de demonstração.
- Persistência em memória. Em produção o site recusa iniciar sem Supabase, a menos que `BOSSA_PREVIEW=1`.
- Pagamento: Pix em modo de simulação sem `MERCADO_PAGO_ACCESS_TOKEN`. Cartão só em simulação.
- Publicação (`PUBLISH_ENABLED`) e anúncios (`ADS_ENABLED`) ficam desligados. Nada é publicado nem gasta verba sem autorização.
- Pendências e o que depende do responsável: `docs/PENDENCIAS.md`.

## Como rodar a prévia localmente
```bash
npm install
cp .env.example .env.local   # opcional: AUTH_SECRET com 32+ caracteres
npm run build
npm run preview              # http://localhost:3000 (usa BOSSA_PREVIEW=1)
```
Desenvolvimento: `npm run dev`.

Contas de demonstração (somente na prévia local, nunca em produção):
- cliente@demo.bossa.local
- gestao@demo.bossa.local (ADMIN 01)
- expedicao@demo.bossa.local (expedição)
- estudio@demo.bossa.local (ADMIN 02)
Senha de desenvolvimento: `bossa-dev-2026`.

## Testes
```bash
npm test          # regras de negócio (Vitest)
npm run typecheck
```

## Estrutura
- `app/(loja)` vitrine e conta · `app/(foco)` entrar, criar conta, recuperar acesso e finalizar compra, com cabeçalho simples · `app/admin` gestão · `app/estudio` estúdio · `app/actions` server actions · `app/api` webhooks
- `lib/domain` regras puras · `lib/services` fluxos com escrita · `lib/data` dados e seed · `lib/payments` Pix e assinatura · `lib/integrations` conectores pendentes · `lib/auth` sessão e senha
- `supabase/migrations/0001_init.sql` esquema proposto com políticas de acesso (não aplicado)
