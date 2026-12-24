# Arquitetura da loja Bossa

## Stack
- Next.js 15 (App Router) + React 19 + TypeScript (strict). CSS próprio, sem framework de utilitários.
- Fontes: Bodoni Moda (títulos, aproximação do Didot) e Jost (corpo), via `next/font/google`.
- Testes: Vitest (`npm test`) para regras de negócio em `tests/unit/`.
- Dados: camada `lib/data/repository.ts` com `read()` e `write()`. Hoje a implementação é em memória (`lib/data/store.ts`), com dados fictícios (`lib/data/seed.ts`). Trocar por Supabase significa reescrever só essa camada.

## Áreas e grupos de rotas
- `app/layout.tsx`: html, fontes, metadados base. Sem cabeçalho.
- `app/(loja)/`: vitrine e conta do cliente. Layout com cabeçalho, sacola, rodapé e Bento. Grupo de rotas: não aparece na URL.
- `app/(foco)/`: telas de uma tarefa só (entrar, criar conta, recuperar acesso e finalizar compra). Cabeçalho simples, sem menu nem sacola, e rodapé curto.
- `app/admin/`: painel de gestão (ADMIN 01). Papéis: `gestao` (tudo) e `expedicao` (só expedição e pedidos). Layout próprio, sem vitrine.
- `app/estudio/`: estúdio de conteúdo (ADMIN 02). Papel: `estudio`. Layout próprio. Não vê endereços nem fotos de expedição.
- `app/api/`: webhooks e endpoints técnicos.
- `app/actions/`: server actions (formulários). Só funções `async` exportadas.

## Módulos de domínio (`lib/domain/`, funções puras, testadas)
- `money.ts`: centavos, formatação em BRL, percentuais.
- `validation.ts`: e-mail, CPF, CEP, senha, texto obrigatório.
- `cart.ts`: linhas da sacola (`addLine`, `setLineQty`, `removeLine`, `removeLines`).
- `pricing.ts`: `computeTotals` (Pix, cupom, acúmulo), `validateCoupon`.
- `shipping.ts`: `quoteShipping`. Fora da área local a cotação fica indisponível, nunca zero.
- `stock.ts`: `reserveStock`, `releaseReservation`, `consumeStock`, `restock`, `shortagesFor`.
- `orders.ts`: máquinas de estado de pagamento e expedição; `canStartFulfillment`.
- `packing.ts`: `evaluatePacking`, `canReleasePacking`, `canMarkShipped`.
- `finance.ts`: `suggestPrice` (custo ÷ (1 − taxas − margem)), `estimatedProfitCents`.
- `catalog.ts`: `filterCatalog`, `searchScore`, `normalizeText`, `matchesDepartment`.
- `bento.ts`: expressões, `nextExpression`, `classifyIntent`, `replyFor` (recusa dados pessoais).
- `content.ts`: tarefas do estúdio, `canRegenerate` (uma vez), `canPublish`, campanhas (`authorizeBudget`, `canActivateCampaign`).
- `snapshot.ts`: `toSnapshot` (recorte do catálogo para o navegador).

## Serviços (`lib/services/`, escrevem no estado)
- `checkout.ts`: `createCheckout` (valida, cota frete, calcula, reserva, cria pedido e Pix; idempotente pela chave).
- `payments.ts`: `applyPaymentEvent` (idempotente por `eventId`; valor divergente vai para conciliação), `releaseExpiredReservations`.

## Pagamentos e integrações (`lib/payments/`, `lib/integrations/`)
- `provider.ts`: Pix. Sem `MERCADO_PAGO_ACCESS_TOKEN` roda em simulação, claramente marcada. Cartão nunca passa pelo servidor.
- `webhook-signature.ts`: HMAC do corpo bruto. Formato do cabeçalho pendente de confirmação.

## Autenticação (`lib/auth/`)
- Senha com scrypt. Sessão em cookie `bossa_session` assinado (HMAC-SHA256), httpOnly, sameSite=lax.
- `getSessionUser()`, `requireRole(papéis, destino)` para layouts e páginas.
- Server actions: `app/actions/auth.ts` (entrar, cadastrar, sair).

## Regras que não podem ser quebradas
1. Preço, frete, total e estoque são sempre calculados no servidor. A sacola do navegador só guarda variante e quantidade.
2. Dinheiro em centavos inteiros.
3. Pagamento aprovado é aplicado uma única vez (evento repetido não muda nada).
4. Expedição só começa com pagamento aprovado e sem conciliação. Liberação exige fotos e conferência, validados no servidor.
5. Nada é publicado, nenhuma campanha é ativada e nenhuma verba é gasta sem autorização. Enquanto `PUBLISH_ENABLED` e `ADS_ENABLED` estiverem desligados, o sistema recusa essas ações.
6. Bento nunca pede senha, código ou cartão.
7. Em produção, a persistência em memória é recusada, a menos que `BOSSA_PREVIEW=1` (só para prévia local).

## Base visual (item 24.01)
Mesma nota do comentário de bloco em `app/globals.css`. Regras para escrever CSS novo; não são variáveis.
- Espaçamento: escala de 4, 8, 12, 16, 24, 32, 48 e 64 px. Margens, preenchimentos e intervalos usam esses valores.
  Exceções do guia: alvos de toque de 44 px e margens de 18 a 24 px no celular. Estilos antigos fora da escala podem ser ajustados quando forem tocados.
- Ícones: traço de 1,4 px, pontas e junções arredondadas, grade de 24 px, cor herdada (currentColor).
  Referência: `.icon-btn svg` e `components/site/Icons.tsx`. Ícone fora de `.icon-btn` repete essa regra.
- Botões: retangulares, raio de 2 px (`--raio`). Sem pílulas e sem degradês.
- Cores: marfim (fundo), linho (áreas secundárias), café (títulos e ações), cacau (leitura e detalhes).
- Tipografia: Bodoni Moda nos títulos, nomes de produto e botões principais; Jost no restante.
  A licença da fonte depende de confirmação do responsável (item 24.07).
- Acessibilidade: foco visível (`:focus-visible`), alvos de 44 px e movimento reduzido respeitado.

## Convenções de UI
- Textos em português do Brasil, com acentos.
- Classes compartilhadas em `app/globals.css`: `.btn`, `.btn--primary`, `.field`, `.input`, `.label`, `.hint`, `.field-error`, `.notice`, `.badge`, `.chip`, `.swatch`, `.table`, `.table-wrap`, `.panel`, `.kpis`, `.kpi`, `.row`, `.h1`, `.h2`, `.h3`, `.lead`, `.eyebrow`, `.muted`, `.price`, `.container`, `.section`.
- Estilo específico de área: CSS Module na própria pasta (`app/admin/admin.module.css`, `app/estudio/estudio.module.css`). Não editar `globals.css` nas áreas.
- Fotografia: arquivos em `public/fotos` (WebP em três larguras; PNG transparente para os recortes), dimensões em `lib/fotos.gen.ts` e componentes `components/ui/Foto.tsx` e `components/ui/FotoPeca.tsx`. As fotos atuais são de demonstração, tiradas das imagens do guia; as reais entram pelo painel, em Produtos. Não existe mais desenho no lugar de foto: peça sem fotografia fica em rascunho.
- Movimento respeita `prefers-reduced-motion`. Alvos de toque de 44 px. Foco visível.
