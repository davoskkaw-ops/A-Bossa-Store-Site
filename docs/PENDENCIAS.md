# Pendências

Este documento lista o que **não** está pronto para produção, o que depende de uma decisão ou autorização de Davi, e o que foi testado. Atualize-o quando uma pendência for resolvida.

Regra de base: nada é publicado, nenhum DNS é alterado, nenhum dado é excluído, nenhum serviço é contratado e nenhuma despesa é gerada sem autorização expressa.

## 1. Depende de autorização ou decisão de Davi

| # | Item | O que é preciso |
|---|------|-----------------|
| 1 | Publicação em abossastore.com.br | O domínio está ligado ao Worker `bossa-site`, na Cloudflare, e ainda mostra a versão anterior (commit `ad07b3e`), rejeitada por Davi. A versão refeita está só no branch. Publicar exige nova autorização expressa. |
| 2 | Hospedagem na Cloudflare | Plano gratuito. O script do Worker tem limite de 3 MiB e as fotos somam cerca de 8 MB: para publicar, as fotos vão para um espaço de arquivos gratuito (Workers KV), que ainda não existe. Criar esse espaço também exige autorização. A Vercel não é usada. |
| 3 | Banco de dados real (Supabase) | Hoje os dados ficam em memória, na prévia. As migrações 0001 e 0002 se aplicam em ordem num Postgres local, mas **não foram aplicadas a nenhum projeto**. Criar o projeto pode gerar custo. |
| 4 | Armazenamento de fotos da expedição | Em produção, a liberação de volume com foto fica bloqueada até existir um serviço de armazenamento de imagens. Contratar esse serviço exige autorização. |
| 5 | Mercado Pago (Pix e cartão) | Sem credenciais. A integração real não foi testada. Ver seção 3. |
| 6 | Envio de e-mail | Nada é enviado. Só o código do cadastro funciona na prévia local, e aparece na tela (`BOSSA_PREVIEW_MOSTRAR_CODIGO=1`). "Recuperar acesso" abre o aplicativo de e-mail da pessoa com um pedido ao atendimento. O modelo do e-mail "Confirme seu e-mail" existe (`lib/services/verificacao-email.ts`), sem provedor ligado. Ligar um provedor exige escolha e pode gerar custo. |
| 7 | Google Ads e Meta Ads | Sem conexão. Ativar anúncio gera gasto: só com autorização expressa e verba definida. Os fluxos estão atrás de `ADS_ENABLED=false`. |
| 8 | Instagram, TikTok e Melhor Envio | Sem conexão. Publicação em redes exige `PUBLISH_ENABLED=true` e autorização. |
| 9 | Fotos das peças | As fotos da prévia são de demonstração: saem das imagens do próprio guia, ampliadas e recortadas (`public/fotos`). Faltam as fotos reais; a lista do que falta está na seção 5. Gerar fotos por IA tem custo e só acontece com autorização expressa. |
| 10 | Dados da marca | Endereços do Instagram e do TikTok, número do WhatsApp, CNPJ e a caixa atendimento@abossastore.com.br, que precisa existir. As políticas estão sem aviso de rascunho, mas precisam de revisão jurídica antes de ir ao ar. |
| 11 | Fonte | O guia pede Didot. A prévia usa Bodoni Moda, por ser uma fonte aberta. Confirmar se há licença para a Didot. |
| 12 | Frete | Entrega local no Recife a R$ 12,00 (provisório). Entrega para fora de Recife aparece como indisponível. Definir a tabela real e se haverá frete grátis a partir de um valor. |
| 13 | Desconto no Pix | Está em 0%. Definir o percentual, se houver. |

## 2. Pendências técnicas para produção

- **Persistência real.** O estado vive na memória do servidor. Em produção, a aplicação recusa iniciar sem `BOSSA_PREVIEW=1`. Falta conectar o repositório ao Supabase. A função `reservar_estoque` (com `FOR UPDATE`) existe no SQL 0002, mas não foi testada num banco de verdade.
- **Autenticação de admin.** O limite de tentativas por e-mail (5 por hora) está feito. Faltam o limite por IP e o 2FA para os painéis de gestão e de estúdio.
- **Cadastro.** O telefone não é guardado. O CPF não é coletado. O botão "Continuar com Google" é uma prévia sem conexão.
- **Código de cadastro.** O fluxo está completo na prévia: código de 6 dígitos, validade de 10 minutos, reenvio a cada 60 segundos e 5 tentativas por código. O envio real depende da seção 1, item 6.
- **Upload de fotos.** A expedição envia fotos: compressão no navegador, até 300 KB, e validação no servidor pela assinatura do arquivo. O painel de produtos envia as fotos dentro do próprio formulário (limite de 4 MB por envio, em `next.config.mjs`). Na prévia, a foto enviada fica guardada com os dados em memória.
- **Pix.** O código copia e cola e o QR Code aparecem na prévia. A geração real depende do Mercado Pago.
- **Login com Google.** O botão está desabilitado. Apple não foi incluído.
- **Orçamento de campanha.** Autorizar verba exige o papel de gestão. O papel de estúdio sozinho não basta.
- **Revisão jurídica e LGPD.** Os textos de políticas precisam de revisão de advogado antes do ar.
- **Assinatura de webhook.** O formato usado é `sha256=` (HMAC do corpo bruto). A Mercado Pago usa `x-signature`. Confirmar o formato na documentação antes de ativar.
- **Estorno e envio.** O estorno depois de envio parcial vai para conciliação manual, sem reposição de estoque e sem cancelar o pedido. Mas o status de expedição ainda fica "cancelado" quando já há um volume enviado. Além disso, marcar um volume como enviado não confere pagamento nem conciliação. Ambos pedem decisão de regra de negócio antes de ativar.

### 2.1 Residuais de segurança no banco

A revisão encontrou 13 achados, todos corrigidos. Estes cinco continuam abertos:

- A gestão perdeu o select direto em `produtos.custo_centavos`. O custo é lido pela tabela `produto_custos`. Confirmar que a tela de gestão lê por ela.
- `authenticated` mantém insert, update e delete em `produtos`, limitados só pelo RLS.
- A função `sem_acesso_anonimo` aceita qualquer exceção como negativa. Uma falha inesperada pode parecer um acesso bloqueado.
- `produtos_so_gestao_publica` depende de `auth.uid()`. Publicação feita com service role pode ser recusada.
- O teste unitário das migrações lê o SQL como texto. A prova de isolamento é o suite `supabase/tests/rls_isolamento.sql`, rodado no Postgres.

### 2.2 Residuais do cadastro

- O registro pendente guarda o hash da senha até o código ser validado ou o cadastro ser cancelado. Quando o código expira ou as tentativas acabam, o hash continua guardado, porque o reenvio depende dele. Decisão proposta: pedir a senha de novo ao reenviar, e apagar o hash ao expirar.
- Depois de um reenvio recusado ou de tentativas esgotadas, a prévia ainda mostra o código antigo, que já não vale. Isso só afeta a prévia.

### 2.3 Bento

- A expressão "entusiasmado" existe, mas nenhum evento a dispara (pedido confirmado, toque e lançamento). Os eventos precisam ser ligados.

## 3. Integrações não testadas de ponta a ponta

- **Mercado Pago (live).** O código de criação de Pix chama `api.mercadopago.com/v1/payments`, mas **não foi testado com credenciais reais**. Em modo simulado, o Pix gera um código de teste com prefixo `SIMULADO-PIX-BOSSA`.
- **Webhook de pagamento.** A rota `app/api/pagamentos/webhook/route.ts` foi testada só com eventos simulados. Confirmar idempotência e assinatura antes de ativar.
- **Melhor Envio.** Adaptador criado, não conectado. O rastreio fica como "ainda não disponível" até lá.
- **Google e Meta Ads.** Adaptadores criados, não conectados e desligados por padrão.

## 4. O que foi testado (estado atual do branch)

- `tsc --noEmit` sem erros.
- Testes unitários: 404 em 30 arquivos, todos passando.
- Banco: migrações 0001 e 0002 aplicadas em ordem num Postgres 16 local descartável, com stubs de `auth`. Suite de isolamento `supabase/tests/rls_isolamento.sql`: 100 verificações ok, nenhuma falha.
- Build da prévia com `BOSSA_PREVIEW=1` concluído.
- Navegador, na prévia local:
  - **Cadastro com código.** Código errado é recusado. Depois de 5 erros, o código deixa de valer. Reenvio antes de 60 segundos é recusado. Reenvio para o mesmo e-mail é recusado pelo limite de tentativas. Código colado com espaço ou hífen é aceito. "Corrigir e-mail" mantém o nome e emite novo código. O cadastro concluído entra em `/conta`, com cookie `httpOnly`.
  - **Expedição com dois volumes.** Divisão em volumes, conferência por volume, foto, lacre, rastreio curto recusado e liberação. O cliente vê `BR1000000001, BR1000000002`.
  - **Compra simulada.** Dois itens, Pix, "Pagamento aprovado", total de R$ 290,00.
  - **Vitrine.** Salvar um look e restaurar a versão anterior devolve o título original. Com um número selecionado, o toque por teclado abre a peça depois de um arrasto horizontal.
  - **Estúdio.** Todas as rotas abrem, sem rolagem horizontal em 390 px. A geração aparece como simulada. A aprovação funciona, o editor salva nova versão e a tela de campanhas não tem botão de ativar.
  - **Bento.** Responde perguntas sem pedir senha ou cartão, muda de expressão (neutro, feliz, triste) e abre pelo teclado. O atalho some em `/checkout` e `/pedido` e aparece em `/conta`.
  - **Varredura responsiva.** 14 páginas em 320, 390, 768, 1440 e 1920 px: sem rolagem horizontal, sem imagem quebrada e com um `h1` por página. O único erro de console é o da página 404, esperado.
- Sem erros de script nas páginas percorridas.

## 5. Pendências visuais conhecidas

Todas dependem de material que só Davi pode fornecer.

- **Fonte.** Títulos em Bodoni Moda enquanto a licença da Didot não é confirmada.
- **Relógio.** A foto disponível corta a pulseira e traz a marca com letras deformadas no mostrador. Faltam um recorte inteiro e uma foto com a marca correta.
- **Calça de alfaiataria.** Só existe a foto no corpo; falta a peça em repouso.
- **Blusa, polo e bolsa.** Faltam as fotos no corpo (a segunda vista do catálogo).
- **Masculino.** Camisa e blazer só têm modelo feminina; falta o retrato para o item Masculino do menu.
- **Terceiro look.** Falta uma foto de corpo inteiro.
- **Bolsa.** As fotos mostram dois modelos diferentes para a mesma peça.
- **Sete peças em rascunho.** Sem fotografia, não aparecem na loja.
- **Nitidez.** As fotos vêm das imagens do guia, ampliadas. Em telas grandes perdem nitidez.
- **Página não encontrada dentro da loja.** Endereço de peça ou de política que não existe mostra a tela "Página não encontrada" com resposta HTTP 200, porque a página já começou a ser enviada quando a falta é descoberta; o Next marca a página como `noindex`. Endereços fora de qualquer rota respondem 404.

## 6. Como rodar a prévia

```bash
npm install
BOSSA_PREVIEW=1 npm run build
BOSSA_PREVIEW=1 npm run start -- -p 3100
```

Para o código de cadastro aparecer na tela da prévia, use `BOSSA_PREVIEW_MOSTRAR_CODIGO=1`.

Contas de demonstração (somente local): `cliente@demo.bossa.local`, `gestao@demo.bossa.local`, `expedicao@demo.bossa.local`, `estudio@demo.bossa.local`. Senha: `bossa-dev-2026`. Os dados vivem só na memória do servidor: reiniciar a prévia volta aos dados iniciais.

## 7. Lacunas da auditoria que continuam abertas

A auditoria contra o guia encontrou 133 lacunas que se fecham sem serviço externo. Esta tabela traz o que ainda falta, com o motivo. Os itens que dependem de serviço externo, autorização ou decisão sua estão nas seções 1 e 2.

Fechados nesta rodada: CAD-11 a CAD-16 (cadastro com código, na prévia), P-57 (volumes na expedição), T01a (varredura responsiva) e T10b (página 404).

| ID | Situação | Requisito | Motivo ou o que falta |
|----|----------|-----------|-----------------------|
| HOM-13 | parcial | Enquadramento por tela de cada foto do herói | `HeroMoment.objectPosition` está no editor. Sem efeito visível até as fotos reais substituírem as ilustrações SVG. |
| HOM-27 | feito | Celular: painel inferior expansível mantendo a referência da foto | No celular, "Neste look" é uma folha inferior que se expande e mantém a foto do look visível acima. |
| SAC-11 | parcial | Sacola local se une à conta ao entrar, sem linhas duplicadas | Feito: `mergeLines` em `lib/domain/cart.ts`, com testes. Falta gravar a sacola na conta do usuário e enviá-la no login. |
| SAC-15 | parcial | Item com preço alterado: destacar a diferença antes de seguir | Feito: a diferença aparece em `role=alert` por item, e Finalizar vira "Aceitar novos preços". Falta o status de preço alterado no pedido. |
| 22.4 | parcial | Sessões revogáveis | Feito: sessões no servidor, encerrar uma ou todas. Falta revisar o restante do requisito. |
| CAD-19 | parcial | Teste de aceite do cadastro por código | Código expirado e código novo: coberto por teste unitário em `tests/unit/vitrine-checkout-rules.test.ts`. Falta a verificação com e-mail real (seção 1, item 6). |
| OPE-35 | parcial | Acompanhar divergências, pagamentos pendentes e falhas de comunicação | Painel "Pagamentos e comunicação" com Pix aguardando e avisos de pagamento com erro. Falta revisar o restante do requisito. |
| P-29 | parcial | Vitrine: editar textos por tela | `HeroMoment` tem título e subtítulo, editáveis no `HeroEditor`. A vitrine pública (`HeroSequence`) ainda não exibe esses textos. |
| P-34 | parcial | Look: confirmar a versão móvel antes de publicar | Checkbox "versão móvel conferida", validado no servidor. A prévia em 390 px aproxima a vitrine, não a reproduz. A conferência precisa ser confirmada a cada salvamento, por design. |
| P-43 | parcial | Promoções: simular total e margem antes de ativar | A margem é total menos custo digitado à mão, antes das taxas. O simulador não seleciona produtos, então não soma `Product.costCents`. |
| P-52 | parcial | Qualidade: títulos, descrições, fotos, textos alternativos, links, endereços canônicos | `/admin/qualidade` verifica título, descrição, fotos, texto alternativo, placeholder, custo, peso, dimensões, slug, vínculos inativos e sobreposição de marcadores. Falta verificar links e endereços canônicos. |
| P-54 | parcial | Alertas de erro, integração desconectada e pedido parado | Pedido parado (mais de 3 dias), pagamento em conciliação e integração desconectada aparecem em `/admin/qualidade`. Erros de gravação não são registrados. |
| P-56 | parcial | Registro 01: conferência com pedido pago, itens, quantidades, cores e tamanhos | Volumes e conferência por volume feitos (P-57) e testados no navegador. Falta comparar o registro com o texto completo do guia. |
| P-60 | parcial | Registro 04: caixa lacrada, rastreio separado, rascunho da foto se o envio falhar | Lacre, rastreio separado e conferência por volume feitos. Falta o rascunho local da foto, que depende de P-58 (armazenamento de fotos em produção). |
| 22.8 | parcial | Catálogo com produto, variações e movimentos de estoque | Ajustes e lotes são gravados. Reservas, baixas e liberações do checkout não são. Tabela `movimentos_estoque` no SQL 0002, não aplicada. |
| 22.10 | parcial | Look com marcadores, produtos e enquadramento | `Look.frame` e `Look.frameMobile`, e posição própria do celular por número (`LookHotspot.mobile`). Não há coordenadas por formato além desses dois. |
| 22.14 | parcial | Identificadores próprios para cobrança, reembolso, volume, foto e rastreio | `Order.estornoRef` existe no tipo, mas os fluxos não o preenchem, porque não há referência do provedor. Volumes e `volume_id` no SQL 0002, não aplicados. |
| 22.16 | parcial | Mudanças sensíveis registradas sem segredos e sem conteúdo de cartão | `lib/domain/auditoria.ts` recusa cartão e segredos, com testes. Ainda não se aplica a todos os eventos gravados. |
| 22.19 | parcial | Dados privados: RLS nas tabelas expostas | Testado no Postgres local com stubs de `auth` (100 verificações). Falta rodar num projeto Supabase real. Residuais na seção 2.1. |
| 22.20 | parcial | Tabelas expostas cobrem todas as entidades do guia | Tabelas criadas no SQL 0002 (looks e marcadores estão na 0001). Não aplicadas a nenhum projeto. |
| T04 | parcial | Cor esgotada, nome longo, imagem ausente, erro de busca, filtro sem resultado | `SearchPanel` tem "Limpar filtros", "Voltar ao catálogo" e estado de erro com "Tentar de novo". A busca é local: a nova tentativa só recalcula. |
| T06e | parcial | Reembolso | Campo `estornoRef` no pedido. Depende da referência do provedor, que não chega aos fluxos atuais. |
| T07a | parcial | Concorrer pela última unidade | Teste unitário com duas compras da última unidade, em memória. A função `reservar_estoque` existe no SQL 0002, mas não foi testada num banco real. |
| 24.01 | não feito | Base: regras de cores, fontes, espaçamento e ícones | Cores e tipografia estão documentadas em `docs/ARQUITETURA.md`. Espaçamento e ícones não têm tokens: criá-los exige decisão de design. A licença da fonte depende do responsável. |
| 24.03d | parcial | Pós-venda com cancelamento pelo cliente | Cancelamento pelo cliente para pedido não pago e ainda a separar. Pedido pago exige estorno pelo provedor de pagamento, que não está ligado. |
| EST-03 | parcial | Criação automática com origem produto, coleção ou campanha | Origens produto e campanha implementadas. A origem coleção fica indisponível com aviso: o catálogo não tem modelo de coleção. |
| EST-14 | parcial | Editor e assistente: canal, formato, cortes, duração, capa, imagens e ordem das cenas | Texto, capa, duração e ordem das cenas são gravados em nova versão, e as anteriores são preservadas. Falta revisar o restante do requisito. |
| BEN-14 | parcial | Atalho discreto, que não cobre a compra | Atalho oculto em `/checkout` e `/pedido/*`, com recuo no celular. Não há barra fixa de compra na loja. |
| 24.11 | feito | Evidências: capturas e gravação curta | Comparações por seção, capturas em sete tamanhos de tela e gravações da abertura, do look e da compra de teste em `/mnt/project-files/bossa/refazer/`. |

Os itens que a auditoria marcou como dependentes de autorização ou serviço externo continuam em aberto por design: envio real de e-mail (CAD-10 a CAD-19, a parte de envio), Melhor Envio, Mercado Pago com cartão, anúncios e redes, e a retenção de dados.

## 8. Reconstrução visual conforme o guia de 55 páginas

Comparativo antes e depois em `/mnt/project-files/bossa/comparativo/` (home, catálogo e página da peça em 1440 px; home e catálogo em 390 px; sobre). Capturas em `/mnt/project-files/bossa/antes/` e `/mnt/project-files/bossa/depois/`.

Feito nesta rodada (código e prévia local, sem publicação):

- Abertura: BOSSA em café atrás da peça, peça centralizada no eixo da logo, sem ficha lateral; a peça leva ao produto.
- Look: palco em largura total com painel fechado; o painel lista as peças, a aberta expandida e as demais com "+".
- Menu B: Novidades pequeno, Feminino e Masculino grandes, Complementos médio.
- Faixa "A Bossa" em 55/45; página Sobre sem metade vazia e sem a nota de pendência.
- Rodapé: marca em cerca de 90% da largura do conteúdo, bandeiras coloridas, sem "a confirmar".
- Catálogo: sem marcadores, cartões com altura de nome fixa, topo mais compacto.
- Página da peça: foto limitada à altura da tela, com modo "caber" para mostrar a peça inteira.
- Bento: atalho de 48 px no celular, oculto enquanto a página rola; cinco expressões já existiam.
- Painéis: indicadores sem sublinhado e com valor acima do rótulo.
- Textos de bastidor removidos da vitrine: "pendência", "aguardando conexão", "a confirmar" (ajuda, entrar, checkout).

Limites que permanecem:

- Fotos reais não existem na prévia. Os placeholders mantêm a mesma geometria. O guia pede fotos editoriais, que entram pelo painel.
- A fonte Didot precisa de licença confirmada. Bodoni Moda continua como aproximação.
- Catálogo em 1440 px: a primeira peça aparece em cerca de 410 px de uma tela de 900 px. O guia pede o primeiro quarto (cerca de 225 px). O cabeçalho fixo e o título ocupam o resto; reduzir mais exige mover a contagem de peças para a linha dos filtros.
- Conta: o bloco "Último pedido" com o status de entrega aparece só com pedidos reais.
- Painéis e estúdio: a estrutura do guia está presente; a tela "Criação automática" do estúdio usa o nome "Visão geral" e a tela de campanhas ainda não foi comparada com a página 20.
- Prévia navegável para o Davi: não publicada. Publicar exige autorização expressa.
