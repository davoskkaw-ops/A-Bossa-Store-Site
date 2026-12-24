# Arquitetura da loja Bossa

## Stack
- Next.js 15 (App Router) + React 19 + TypeScript (strict). CSS próprio, sem framework de utilitários. As únicas dependências são next, react, react-dom, qrcode e server-only.
- Fontes: Bodoni Moda (títulos, aproximação do Didot) e Jost (corpo), via `next/font/google`. A itálica é uma declaração separada, sem pré-carregamento: só é baixada quando aparece texto em itálico.
- Testes: Vitest (`npm test`) para regras de negócio em `tests/unit/`.
- Dados: camada `lib/data/repository.ts` com `read()` e `write()`. Hoje a implementação é em memória (`lib/data/store.ts`), com dados fictícios (`lib/data/seed.ts`). Trocar por Supabase significa reescrever só essa camada. Os campos criados depois das migrações 0001 e 0002 são opcionais no estado e ainda não estão no SQL (seção "Estado que ainda não está nas migrações").
- Publicação: Worker na Cloudflare, com as fotos e as fontes num espaço KV. Passo a passo em `docs/CLOUDFLARE.md`.

## Áreas e grupos de rotas
- `app/layout.tsx`: html, fontes, metadados base. Sem cabeçalho.
- `app/(loja)/`: vitrine e conta do cliente. Layout com cabeçalho, sacola, rodapé e Bento. Grupo de rotas: não aparece na URL.
- `app/(foco)/`: telas de uma tarefa só (entrar, criar conta, recuperar acesso e finalizar compra). Cabeçalho simples, sem menu nem sacola, e rodapé curto.
- `app/admin/`: painel de gestão (ADMIN 01). Papéis: `gestao` (tudo) e `expedicao` (só expedição e pedidos). Layout próprio, sem vitrine.
- `app/estudio/`: estúdio de conteúdo (ADMIN 02). Papel: `estudio`. Layout próprio. Não vê endereços nem fotos de expedição.
- `app/api/`: aviso de pagamento (`pagamentos`), sacola da conta (`sacola`) e anexos do atendimento (`anexos`).
- `middleware.ts`: só guarda, para `/admin` e `/estudio`, o endereço que a pessoa pediu, para a entrada devolver ao lugar certo. Não decide acesso: quem decide são as guardas no servidor (`requireRole`, `requireUser`, `exigirGestao` e as guardas de cada página do estúdio).
- Conta do cliente: o layout não exige sessão. Toda página nova de `/conta` chama `requireUser` com o próprio endereço (`tests/unit/loja-conta-sessao.test.ts` cobra isso).
- Espera entre páginas: não existe `app/(loja)/loading.tsx` na raiz da loja, porque ele esconderia a página inicial até um script rodar. Cada seção da loja tem o próprio `loading.tsx`, que reexporta `LojaCarregando` (há teste que cobra isso).
- Endereços internos que valem conhecer: `/admin/avisos` (tudo o que o sino conta), `/admin/financeiro/verbas` (fila de verbas de campanha, só gestão), `/admin/estoque/avisos` (pedidos de aviso de reposição), `/admin/vitrine/previa` (prévia da abertura e do look antes de publicar; fica em `app/(loja)/admin` para usar a casca da loja), `/admin/configuracoes/textos`, `/admin/configuracoes/emails` e `/admin/configuracoes/equipe`.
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
- `busca.ts`: `contemPalavras` (palavras em qualquer ordem), usada nas buscas do painel. Na loja, a busca procura em nome, categoria, palavras de busca e marca; a descrição não conta.
- `prazos.ts`: `PRAZO_DO_PAGAMENTO_MIN` (30 minutos), a mesma constante para a validade do Pix e para a reserva de estoque. No cartão, a reserva vale até a resposta.
- `recebimento.ts`: `valorPago`, `recebimentoEmAberto` e `fraseDoRecebimento`, para o pagamento que chega com valor diferente do total.
- `finance.ts` também traz `valorDaVendaCents`, o único ponto que diz quanto vale a venda de um pedido (o valor que entrou e foi aceito), e a conciliação (`conciliarPedidos`).
- `contestacao.ts`, `reembolso.ts`, `retirada.ts`, `parcelas.ts` e `vencimentos.ts`: regras da contestação de cobrança, da devolução de dinheiro, da retirada combinada, das parcelas e dos prazos vencidos.
- `atendimento.ts`: protocolos de mensagem, troca (TRC-) e devolução (DEV-), com `faltaDevolver`.
- `textos.ts`, `textos-padrao.ts` e `textos-email.ts`: textos da loja, links e modelos de e-mail editáveis pelo painel (rascunho, publicar e restaurar). Sem publicação, valem os padrões.
- `enquadramento.ts`, `framing.ts`, `abertura.ts` e `fotos.ts`: recortes da abertura, dos looks e das peças do estúdio por formato (50 é o centro; aproximação de 100% a 150%).
- `sessions.ts`, `segundo-fator.ts`, `limite-de-acesso.ts`, `tentativas.ts` e `verificacao-email.ts`: sessões revogáveis, verificação em duas etapas, limites por endereço e códigos de seis dígitos.
- `packing.ts`, `fotos-expedicao.ts` e `relatorio-expedicao.ts`: conferência, fotos (com versões anteriores) e relatório da expedição.
- `quality.ts`, `paginacao.ts`, `historico-cliente.ts`, `auditoria.ts` e `preferences.ts`: verificações de qualidade do catálogo, páginas das listas, histórico do cliente, registro sem segredos e preferências de contato.

## Serviços (`lib/services/`, escrevem no estado)
- `checkout.ts`: `createCheckout` (valida, cota frete, calcula, reserva, cria pedido e Pix; idempotente pela chave).
- `payments.ts`: `applyPaymentEvent` (idempotente por `eventId`; valor diferente do total espera a decisão da gestão e não vence), `releaseExpiredReservations`.
- `recebimento.ts`: `aceitarRecebido` e `devolverRecebido`, a decisão da gestão sobre o valor diferente, uma vez só.
- `cancelamento.ts`, `reembolso.ts` e `contestacao.ts`: cancelar fecha o pedido e solta a peça na hora, e só depois o provedor encerra a cobrança; a devolução de dinheiro é só registrada (o dinheiro volta pelo painel do provedor); a contestação retém a expedição até o resultado.
- `fulfillment.ts`: fila e etapas da expedição, com as ações que cabem em cada situação do pedido.
- `atendimento.ts`: mensagens e protocolos. Concluir uma devolução exige o dinheiro registrado no pedido depois da abertura do protocolo; envio repetido em até 10 segundos devolve o mesmo protocolo.
- `sacola.ts`: sacola guardada na conta. No navegador, cada linha tem dono (visitante ou conta): ao entrar, a linha de visitante se une à da conta; linha de outra conta nunca aparece nem é gravada; sair esvazia o navegador.
- `textos.ts`, `configuracoes.ts` e `historico.ts`: publicação de textos, regras comerciais e histórico com os nomes que a equipe reconhece.
- `estoque.ts`, `reposicao.ts`, `admin-catalog.ts` e `financeiro.ts`: lista do estoque, avisos de reposição, catálogo no painel (com os indicadores da Visão geral) e lançamentos.
- `content.ts` e `campaigns.ts`: peças do estúdio e campanhas. A rejeição vale para a versão que está na tela; "Publicado" só aparece com a confirmação de todos os canais; o total máximo da verba é o limite por dia vezes os dias do período.
- `acesso.ts`, `limite-de-acesso.ts`, `verificacao-email.ts` e `recuperacao-senha.ts`: verificação em duas etapas, limites e alertas de acesso, cadastro e nova senha por código.
- `emails-pedido.ts`, `emails-protocolo.ts`, `emails-reposicao.ts` e `email-moldura.ts`: mensagens preparadas. Nada é enviado enquanto não houver serviço de e-mail; elas ficam na caixa de saída do estado.

## Pagamentos e integrações (`lib/payments/`, `lib/integrations/`)
- `provider.ts`: Pix. Sem `MERCADO_PAGO_ACCESS_TOKEN` roda em simulação, claramente marcada. Cartão nunca passa pelo servidor.
- `webhook-signature.ts`: HMAC do corpo bruto. Formato do cabeçalho pendente de confirmação.
- `lib/integrations/publicacao.ts`: `ENVIOS_AO_CANAL` está vazio. Para ligar um canal, a função de envio entra ali, recebe uma chave que não muda entre tentativas e devolve identificador e horário.

## Autenticação (`lib/auth/`)
- Senha com scrypt. Sessão em cookie `bossa_session` assinado (HMAC-SHA256), httpOnly, sameSite=lax. A sessão também fica guardada no servidor: revogar vale na requisição seguinte, e trocar ou recuperar a senha encerra as outras sessões da conta.
- `getSessionUser()`, `requireUser(destino)` e `requireRole(papéis, destino)` para layouts e páginas.
- Contas internas (gestão, expedição e estúdio) entram em duas etapas: senha e código do aplicativo autenticador (TOTP), com dez códigos de recuperação de uso único. Entre os dois passos existe só um bilhete de cinco minutos, que não abre nada sozinho (`lib/auth/bilhete.ts`, `lib/auth/entrada.ts`, `lib/services/acesso.ts`). Exceção: as quatro contas de demonstração entram só com a senha, e só quando `BOSSA_CONTAS_DEMO` não está desligada; no site público ela fica em 0.
- Limites por endereço (`cf-connecting-ip`, depois o primeiro `x-forwarded-for`): 20 entradas malsucedidas em 15 minutos e 10 pedidos de código em 1 hora. Ainda não há limite por conta para a senha da equipe (ver `docs/PENDENCIAS.md`).
- Alertas de acesso ficam na auditoria (área `acesso`) e aparecem por sete dias em Avisos e no sino. Equipe e acesso: `/admin/configuracoes/equipe`.
- Server actions: `app/actions/auth.ts` (entrar, cadastrar, sair) e as demais em `app/actions/`. Cada ação confere o papel no servidor.

## Regras que não podem ser quebradas
1. Preço, frete, total e estoque são sempre calculados no servidor. A sacola do navegador só guarda variante e quantidade.
2. Dinheiro em centavos inteiros.
3. Pagamento aprovado é aplicado uma única vez (evento repetido não muda nada).
4. Expedição só começa com pagamento aprovado e sem conciliação. Liberação exige fotos e conferência, validados no servidor.
5. Nada é publicado, nenhuma campanha é ativada e nenhuma verba é gasta sem autorização. Enquanto `PUBLISH_ENABLED` e `ADS_ENABLED` estiverem desligados, o sistema recusa essas ações.
6. Bento nunca pede senha, código ou cartão.
7. Em produção, a persistência em memória é recusada, a menos que `BOSSA_PREVIEW=1` (só para prévia local).
8. Vitrine, looks e textos: salvar guarda rascunho e a loja só muda ao publicar. Publicar abertura ou look confere a versão que a tela mostrou; se outra pessoa publicou depois, a publicação é recusada com nome e hora e o rascunho fica guardado.
9. O valor de uma venda sai sempre de `valorDaVendaCents`. Pagamento com valor diferente do total não entra nas vendas enquanto a gestão não decide.
10. A sacola do navegador nunca mostra nem grava linha de outra conta.
11. Contas de demonstração nunca funcionam no site público (`BOSSA_CONTAS_DEMO=0`), e o código de cadastro nunca aparece na tela fora da prévia local.

## Estado que ainda não está nas migrações
Campos opcionais criados depois do SQL 0002. Precisam entrar numa migração quando o banco real for ligado.
- Pedido: `previousPayments`, `requestedCoupon`, `cancelledAt`, `refunds`, `pickup`, `payment.installments`, `disputes`, `received` (valor recebido, total do pedido, horário, referências e decisão), `storeDiscountCents` e `chargeToClose`; os itens guardam `unitCostCents` e `unitExpenseCents` do dia da venda. Eventos do pedido podem ser `soGestao`.
- Loja: `heroDraft`, `heroCutouts`, `textos`, `restockRequests`, `restockEmails`, `photoAccesses`, `accessAttempts` e as configurações de parcelas e de retirada. Look: `draft` e cor por número. Conta: `cart`.
- Estúdio: `Campaign.budgetRefusal`, `ContentVersion.rejeicao` e o enquadramento por formato guardado na versão.
- Atendimento e expedição: `Exchange.restocked`, mensagens de protocolo, versões anteriores das fotos (até cinco por foto, só para a gestão).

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
- Estilo específico de área: CSS Module na própria pasta (`app/admin/admin.module.css`, `app/estudio/estudio.module.css`). Não editar `globals.css` nas áreas. Exceção: o aviso de espera da loja usa `.loja-espera` e `.loja-espera__linha` em `globals.css`, porque com folha própria o Next deixa de levar a página nova ao topo.
- Visão geral da gestão: "Para resolver hoje" guarda as três linhas do guia (pedidos para enviar, estoque baixo e mensagens). O que mais pede ação vira uma só linha de apoio (`components/admin/outras-pendencias.ts`); as pendências de cadastro ficam em Avisos e no sino.
- Fotografia: arquivos em `public/fotos` (WebP em três larguras; PNG transparente para os recortes), dimensões em `lib/fotos.gen.ts` e componentes `components/ui/Foto.tsx` e `components/ui/FotoPeca.tsx`. As fotos atuais são de demonstração, tiradas das imagens do guia; as reais entram pelo painel, em Produtos. Não existe mais desenho no lugar de foto: peça sem fotografia fica em rascunho. `precarregarFoto` é só para a foto principal da página. Tela fora da casca da loja que mostra fotos precisa montar `FotosQueFalham`.
- Look: `components/store/look-selecao.ts` concentra as regras. Tocar em um número só consulta a peça; escolher uma opção ou usar o "+" é o que a mantém na compra. Opção esgotada pode ser tocada e oferece o aviso de reposição.
- Abertura: no computador, a peça ocupa 74% da altura útil; em pé, até 60% da largura no celular e 52% a partir de 600 px. Acima disso o blazer cobre O, S e S e o nome BOSSA deixa de ser lido atrás da peça (`tests/unit/home-abertura-nome-legivel.test.ts`).

## Para quem desenvolve
- Variáveis de ambiente: `.env.example`. A consulta de CEP usa `BOSSA_CEP_SERVICO` (viacep, teste ou desligado).
- Prazos vencidos são aplicados na leitura, no máximo a cada 30 segundos. Com banco de dados, isso deve virar tarefa agendada.
- Com várias cópias de trabalho do repositório (git worktree), não usar `git stash`: a pilha é uma só para todas.
- Capturas em massa usam `next build` e `next start`, não `next dev`: o servidor de desenvolvimento reinicia ao chegar ao limite de memória e perde dados e sessões.
- Movimento respeita `prefers-reduced-motion`. Alvos de toque de 44 px. Foco visível.
