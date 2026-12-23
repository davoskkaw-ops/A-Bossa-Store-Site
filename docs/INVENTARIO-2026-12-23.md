# Inventário e matriz — briefing de 23 de dezembro de 2026

Base consultada: repositório `davoskkaw-ops/A-Bossa-Store-Site`, branch de origem `claude/project-thread-n0eiab`.
Materiais consultados: código, `README.md`, `docs/ARQUITETURA.md`, `docs/ESPECIFICACAO.md`, `docs/PENDENCIAS.md`, testes unitários, `.env.example`.
Não recebidos: logotipo definitivo, recortes PNG comerciais, fotos editoriais reais, fontes Didot licenciadas, credenciais de pagamento/frete, guia de 55 páginas, capturas anteriores.

Classificação: **funcionando**, **parcial**, **ausente**, **sem acesso**.

## 1. Resumo da prioridade (etapa 16.1)

- Prioridade comercial: moda primeiro. A pessoa precisa ver roupa, entender o look e conseguir comprar uma peça, um perfume ou um relógio direto.
- Primeira tela: fundo marfim, BOSSA em grande escala, peça em PNG transparente na frente das letras, quatro peças na rolagem começando por roupa, cabeçalho transparente que some ao descer e volta ao subir.
- Admin da Loja: operação comercial (“O que exige minha atenção hoje?”).
- Admin de Conteúdo: experiência visual, looks, mídia e peças sociais.
- Bento: assistente interno dos dois painéis, em português, com as permissões de quem usa.

## 2. Inventário do que existe hoje

### Rotas da loja pública

| Item | Estado | Nota |
|------|--------|------|
| `/` home | parcial | Abertura com BOSSA e quatro peças; faltam Moda, Complementos e a ordem do briefing de 23/12 |
| `/feminino`, `/masculino` | parcial | Caminhos existem; o briefing pede Homens e Mulheres |
| `/complementos` | funcionando | Relógios, perfumes e acessórios no mesmo departamento |
| `/novidades` | funcionando | Fora do menu proposto; pode permanecer como filtro |
| `/busca` | parcial | Acentos ok; “camiza” não sugere “camisa” |
| `/produto/[slug]` | parcial | Variante, galeria e compra existem; imagens são SVG |
| `/sacola` | funcionando | Revisão, cupom e frete simulados |
| `/checkout` | parcial | Exige conta; o briefing propõe visitante |
| `/pedido/[id]` | parcial | Exige login |
| `/conta/*` | funcionando | Cadastro, pedidos, endereços, trocas |
| `/sobre`, `/ajuda`, `/politicas/[slug]` | parcial | Textos provisórios; dados oficiais ausentes |
| 404 | funcionando | Caminho de volta à loja |

### Rotas internas

| Item | Estado | Nota |
|------|--------|------|
| `/admin` visão geral | parcial | Indicadores existem; falta o título “O que exige minha atenção hoje?” |
| `/admin/produtos` | funcionando | Criar, editar, publicar |
| `/admin/estoque` | parcial | Saldo físico/reservado/disponível; o briefing chama de Variantes |
| `/admin/pedidos` | funcionando | Lista e detalhe |
| `/admin/clientes` | ausente | Dados existem em `users`, sem tela própria |
| `/admin/promocoes` | parcial | Cupons; simulação de margem incompleta |
| `/admin/financeiro` | parcial | Precificação com divisor ≤ 0; margem 30% não é o padrão quando falta regra |
| `/admin/configuracoes` | funcionando | Parâmetros comerciais |
| `/admin/vitrine` | parcial | Editor de abertura e looks no painel comercial |
| `/estudio/*` | parcial | Estúdio de conteúdo; falta editor da home com prévia desktop/celular, looks, rascunho/publicação e exportação 9:16 / 4:5 |
| Bento na vitrine | parcial | Assistente público; o briefing pede Bento interno nos painéis |

### Componentes, dados, integrações, fontes, mídias, testes

| Item | Estado | Nota |
|------|--------|------|
| Paleta marfim/linho/café/cacau | funcionando | Tokens em `globals.css` |
| Didot | ausente | Sem arquivo licenciado; prévia usa Bodoni Moda |
| Jost | funcionando | `next/font/google` |
| PNG com transparência | ausente | `ProductArt` desenha SVG com fundo |
| Cabeçalho recolher/voltar | ausente | Cabeçalho sticky sólido |
| Menu editorial | parcial | Tela cheia, mas destinos do guia antigo e busca fora do menu |
| Look com lista sincronizada | parcial | Lista existe; painel ainda segue o guia antigo |
| Checkout visitante | ausente | Conta obrigatória |
| Pix/cartão | parcial | Simulação marcada; Mercado Pago sem credencial — **sem acesso** real |
| Frete | parcial | Entrega local Recife simulada; Melhor Envio **sem acesso** |
| Persistência | parcial | Memória na prévia; Supabase **sem acesso** |
| E-mail | parcial | Código na tela; envio real **sem acesso** |
| Testes unitários | funcionando | Vitest, regras de negócio |
| Testes de navegador | ausente | Sem Playwright no repositório |

## 3. Matriz requisito / tela / estado atual / mudança / teste / evidência

| Requisito | Tela | Estado atual | Mudança | Teste | Evidência |
|-----------|------|--------------|---------|-------|-----------|
| Paleta aprovada | Todas | funcionando | Manter tokens | Visual 1440/390 | Capturas |
| Didot + Jost | Todas | parcial | GFS Didot (OFL) como substituição temporária da Didot comercial; Jost mantida | Conferir contraste e aviso de licença | Docs + captura da abertura |
| PNG transparente | Abertura, catálogo, produto, look | ausente | Recortes PNG de demonstração, identificados | Alpha real; sem retângulo branco | Arquivos em `public/media/demo` |
| Abertura 4 peças, começa por roupa | Home | parcial | Camisa primeiro; PNG; nome e “Ver peças”; “Ir para a coleção” | Rolar, voltar, pular | Captura abertura |
| Cabeçalho transparente, some/volta | Home | ausente | Overlay; esconde ao descer; volta ao subir; BOSSA compacta depois da abertura | Desktop e celular | Captura |
| Home: Moda, Complementos, Sobre, Look, rodapé | Home | parcial | Reordenar e incluir Homens/Mulheres e três famílias | Cinco segundos: loja de moda | Captura home |
| Menu editorial | Menu | parcial | Roupas, Complementos, Looks, Sobre; busca no topo; Voltar | Teclado e toque | Captura menu |
| Busca camiza → camisa | Busca | parcial | Distância de edição + aviso, sem substituir em silêncio | Digitar “camiza” | Teste unitário + tela |
| Unissex nos dois públicos, uma vez no geral | Catálogo | funcionando | Rótulos Homens/Mulheres | Filtro geral | Teste unitário |
| Página de produto | Produto | parcial | PNG, guia de medidas, troca de variante | Trocar cor/tamanho | Captura produto |
| Look numerado + lista | Home | parcial | Lista sempre visível; total só dos selecionados; persistir ao voltar | Comprar só a camisa | Captura look |
| Visitante, Pix/cartão simulados | Checkout | parcial | Compra sem conta; e-mail; simulação marcada | Compra de teste | Pedido no admin |
| Validação servidor, idempotência, última unidade | Checkout | funcionando | Manter | Testes existentes | Vitest |
| Admin Início | `/admin` | parcial | Pergunta do dia e alertas com link | Login gestão | Captura admin |
| Variantes | `/admin/variantes` | parcial | Renomear estoque; físico/reservado/disponível | Ajuste com motivo | Tela |
| Clientes | `/admin/clientes` | ausente | Lista com acesso restrito à gestão | Papel estúdio recusado | Tela |
| Precificação 30% e divisor ≤ 0 | Financeiro | parcial | Padrão 30%; interromper se divisor ≤ 0 | Teste unitário | Vitest |
| Admin de Conteúdo | `/conteudo` | parcial | Home, biblioteca, looks, publicação, redes, fila de vídeo | Trocar foto, mover ponto, restaurar | Captura conteúdo |
| Bento interno | Painéis | ausente | Chat nos dois painéis; permissão; simulação vs execução | Editor sem margem/clientes | Teste + captura |
| 404 | 404 | funcionando | Links Homens/Mulheres/Roupas | Abrir URL inexistente | Tela |
| Sem merge/produção | Git | — | Branch + PR apenas | Conferir | PR aberto |

## 4. Premissas desta execução

1. Didot comercial (Linotype/Monotype) não está no repositório e não há licença. Uso temporário: **GFS Didot** (SIL Open Font License), com aviso visível no Admin de Conteúdo. Não é a Didot comercial.
2. Recortes PNG são **demonstração de desenvolvimento**, desenhados para ter canal alpha. Não são fotos comerciais.
3. Pagamento, frete, e-mail e redes permanecem em simulação. Nenhuma cobrança, envio ou publicação real.
4. Persistência continua em memória na prévia (`BOSSA_PREVIEW=1`).
5. “Complementos” permanece como nome provisório da aba secundária.
6. Compra como visitante entra porque o briefing de 23/12 a propõe; o guia antigo pedia conta obrigatória. A decisão atual prevalece.
7. Bento sai da vitrine pública e entra nos dois painéis, conforme a seção 14.
8. Não há publicação, DNS, merge em main nem reaproveitamento de Maison DM.

## 5. Sem acesso nesta execução

- Projeto Supabase, Mercado Pago, Melhor Envio, provedor de e-mail, Instagram/TikTok, Google/Meta Ads.
- Arquivos Didot licenciados e fotos reais da operação.
- Aparelho físico: a verificação de tela usa Chromium nas larguras 1440, 390 e 320.
