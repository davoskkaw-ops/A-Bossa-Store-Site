# Pendências

Este documento lista o que **não** está pronto para produção, o que depende de uma decisão ou autorização de Davi, e o que foi testado. Atualize-o quando uma pendência for resolvida.

Regra de base: nada é publicado, nenhum DNS é alterado, nenhum dado é excluído, nenhum serviço é contratado e nenhuma despesa é gerada sem autorização expressa.

**Estado do branch em 25/12/2026.** A versão testada de ponta a ponta e apresentada a Davi continua sendo o commit `926315b` (seções 4, 8 e 9). Os commits depois dele trazem a quarta rodada de correções (troca e estorno, expedição, acesso, textos, listas do painel, catálogo e loja), já unida e com os 1.748 testes automáticos passando, mas ainda em conferência no navegador. Este documento será atualizado quando a conferência terminar. Nada disso está publicado.

## 1. Depende de autorização ou decisão de Davi

| # | Item | O que é preciso |
|---|------|-----------------|
| 1 | Publicação em abossastore.com.br | O domínio está ligado ao Worker `bossa-site`, na Cloudflare, e ainda mostra a versão anterior (commit `ad07b3e`), rejeitada por Davi. A versão refeita e corrigida está só no branch (seções 8 e 9). Publicar exige nova autorização expressa, dada para a versão que será publicada. |
| 2 | Hospedagem na Cloudflare | Plano gratuito. O script do Worker tem limite de 3 MiB: para publicar, as fotos e as fontes (cerca de 8,4 MB) vão para um espaço de arquivos gratuito (Workers KV), que ainda não existe. Criar esse espaço também exige autorização. O pacote de publicação foi testado localmente; o passo a passo e a medida do tamanho estão em `docs/CLOUDFLARE.md`. |
| 3 | Banco de dados real (Supabase) | Hoje os dados ficam em memória, na prévia. As migrações 0001 e 0002 se aplicam em ordem num Postgres local, mas **não foram aplicadas a nenhum projeto**. Criar o projeto pode gerar custo. |
| 4 | Armazenamento de fotos da expedição | Em produção, a liberação de volume com foto fica bloqueada até existir um serviço de armazenamento de imagens. Contratar esse serviço exige autorização. |
| 5 | Mercado Pago (Pix e cartão) | Sem credenciais. A integração real não foi testada. Ver seção 3. |
| 6 | Envio de e-mail | Nada é enviado. As mensagens de pedido, de troca e devolução e de "Sua peça voltou" são preparadas e ficam guardadas numa caixa de saída; os modelos são editáveis em Configurações > E-mails. Os códigos do cadastro e da nova senha só funcionam na prévia local, onde aparecem na tela (`BOSSA_PREVIEW_MOSTRAR_CODIGO=1`). No site público de demonstração, quem esquece a senha depende do atendimento. Faltam o serviço de envio, o remetente e a caixa de atendimento. |
| 7 | Google Ads e Meta Ads | Sem conexão. Ativar anúncio gera gasto: só com autorização expressa e verba definida. Os fluxos estão atrás de `ADS_ENABLED=false`. |
| 8 | Instagram, TikTok e Melhor Envio | Sem conexão. Publicação em redes exige `PUBLISH_ENABLED=true` e autorização. |
| 9 | Fotos das peças | As fotos da prévia são de demonstração: saem das imagens do próprio guia, ampliadas e recortadas (`public/fotos`). Faltam as fotos reais; a lista do que falta está na seção 5. Gerar fotos por IA tem custo e só acontece com autorização expressa. |
| 10 | Dados da marca | Endereços do Instagram e do TikTok, número do WhatsApp, e-mail de atendimento e lista de meios de pagamento são preenchidos pelo painel, em Configurações > Textos da loja. Enquanto faltam, a loja não mostra link vazio e a falta aparece em Avisos. Falta também o CNPJ, e a caixa atendimento@abossastore.com.br precisa existir. As políticas estão sem aviso de rascunho, mas precisam de revisão jurídica antes de ir ao ar (inclusive a frase nova sobre o aviso de reposição, em Privacidade). |
| 11 | Fonte | O guia pede Didot. A prévia usa Bodoni Moda, por ser uma fonte aberta. Confirmar se há licença para a Didot. |
| 12 | Frete | Entrega local no Recife a R$ 12,00 (provisório). Entrega para fora de Recife aparece como indisponível. Definir a tabela real e se haverá frete grátis a partir de um valor. |
| 13 | Desconto no Pix | Está em 0%. Definir o percentual, se houver. |
| 14 | Retirada e parcelas | A retirada combinada está desligada: definir se haverá, onde e em que horários. O cartão está só à vista: definir o número de parcelas e a parcela mínima. Conferir com a conta do Mercado Pago as bandeiras realmente aceitas. |
| 15 | Quem faz o quê | Quem atende as mensagens, quem autoriza verba de campanha e quem aprova o conteúdo do estúdio. Se o CPF será pedido no cadastro ou na compra. |
| 16 | Arquivos privados | Anexos do atendimento (PDF, JPG, PNG ou WEBP de até 5 MB) e fotos da expedição ficam hoje na memória do servidor da prévia. Em produção, precisam de um armazenamento privado; contratar exige autorização. |
| 17 | Operação segura | Antes de vender de verdade: credenciais separadas por ambiente, teste de restauração de cópia de segurança e prazo de guarda dos dados. Nada disso existe ainda, porque não há banco real. |
| 18 | Consulta de CEP | A loja usa o ViaCEP, consulta pública e sem contrato. Confirmar se esse serviço serve para a operação ou se haverá outro. |

## 2. Pendências técnicas para produção

- **Persistência real.** O estado vive na memória do servidor. Em produção, a aplicação recusa iniciar sem `BOSSA_PREVIEW=1`. Falta conectar o repositório ao Supabase. A função `reservar_estoque` (com `FOR UPDATE`) existe no SQL 0002, mas não foi testada num banco de verdade.
- **Acesso da equipe.** Feitos: verificação em duas etapas obrigatória para as contas internas (aplicativo autenticador e dez códigos de recuperação), limite por endereço (20 entradas malsucedidas em 15 minutos e 10 pedidos de código por hora), sessões que a gestão encerra e alertas de acesso em Avisos. As contas de demonstração são a exceção e não existem no site público. Falta o limite por conta: hoje, trocando de endereço, a senha e o código da equipe podem ser tentados sem fim. Faltam também o limite de tentativas na troca de senha e marcar um alerta como visto.
- **Cadastro.** O telefone não é guardado. O CPF não é coletado. O botão "Continuar com Google" é uma prévia sem conexão.
- **Código de cadastro.** O fluxo está completo na prévia: código de 6 dígitos, validade de 10 minutos, reenvio a cada 60 segundos e 5 tentativas por código. O envio real depende da seção 1, item 6.
- **Upload de fotos.** A expedição envia fotos: compressão no navegador, até 300 KB, e validação no servidor pela assinatura do arquivo. O painel de produtos envia as fotos dentro do próprio formulário (limite de 4 MB por envio, em `next.config.mjs`). Na prévia, a foto enviada fica guardada com os dados em memória.
- **Pix.** O código copia e cola e o QR Code aparecem na prévia. A geração real depende do Mercado Pago.
- **Login com Google.** O botão está desabilitado. Apple não foi incluído.
- **Orçamento de campanha.** Autorizar verba exige o papel de gestão. O papel de estúdio sozinho não basta.
- **Revisão jurídica e LGPD.** Os textos de políticas precisam de revisão de advogado antes do ar.
- **Assinatura de webhook.** O formato usado é `sha256=` (HMAC do corpo bruto). A Mercado Pago usa `x-signature`. Confirmar o formato na documentação antes de ativar.
- **Estorno, troca e envio.** As travas da expedição foram refeitas: cada situação do pedido só oferece as ações que cabem. O que continua aberto está na seção 9: a troca concluída não baixa a peça nova do estoque, o pedido estornado por inteiro continua "Em conciliação" e o lucro fica acima do real depois de estorno com envio parcial.

### 2.1 Residuais de segurança no banco

A revisão encontrou 13 achados, todos corrigidos. Estes cinco continuam abertos:

- A gestão perdeu o select direto em `produtos.custo_centavos`. O custo é lido pela tabela `produto_custos`. Confirmar que a tela de gestão lê por ela.
- `authenticated` mantém insert, update e delete em `produtos`, limitados só pelo RLS.
- A função `sem_acesso_anonimo` aceita qualquer exceção como negativa. Uma falha inesperada pode parecer um acesso bloqueado.
- `produtos_so_gestao_publica` depende de `auth.uid()`. Publicação feita com service role pode ser recusada.
- O teste unitário das migrações lê o SQL como texto. A prova de isolamento é o suite `supabase/tests/rls_isolamento.sql`, rodado no Postgres.

### 2.2 Residuais do cadastro e da recuperação de senha

- O registro pendente guarda o hash da senha até o código ser validado ou o cadastro ser cancelado. Quando o código expira ou as tentativas acabam, o hash continua guardado, porque o reenvio depende dele. Decisão proposta: pedir a senha de novo ao reenviar, e apagar o hash ao expirar.
- Depois de um reenvio recusado ou de tentativas esgotadas, a prévia ainda mostra o código antigo, que já não vale. Isso só afeta a prévia.
- A recuperação de senha usa o mesmo código de seis dígitos do cadastro (`lib/services/recuperacao-senha.ts`): validade de 10 minutos, reenvio a cada 60 segundos e 5 tentativas por código. A resposta é a mesma com ou sem conta, para não revelar quem é cliente. Ao salvar a senha nova, as outras sessões da conta são encerradas.
- Cadastro e recuperação dividem, por e-mail, o intervalo de reenvio e o limite de tentativas erradas por hora. Quem acabou de pedir um código de cadastro espera até 60 segundos para pedir o de nova senha.
- Sem serviço de e-mail, o código só aparece na tela com `BOSSA_PREVIEW_MOSTRAR_CODIGO=1`. No site público de demonstração, cadastro e recuperação não se concluem: a tela indica o e-mail do atendimento.

### 2.3 Bento

- As cinco expressões estão desenhadas. Na loja aparecem quatro: neutro em repouso, feliz ao pôr uma peça na sacola, triste quando a peça está indisponível ou algo falha, e entusiasmado quando o pagamento é confirmado na página do pedido (conferido na compra de teste). A irritada fica só na página de prévia do mascote, porque o guia a reserva a momentos lúdicos e nunca dirigida ao cliente.
- Os eventos "toque" e "lançamento" existem no código (`nextExpression`), mas nenhuma tela os dispara.
- As respostas vêm de regras fixas e do catálogo. Pedido, rastreio e troca levam à página da conta ou ao formulário de atendimento, que gera protocolo.

## 3. Integrações não testadas de ponta a ponta

- **Mercado Pago (live).** O código de criação de Pix chama `api.mercadopago.com/v1/payments`, mas **não foi testado com credenciais reais**. Em modo simulado, o Pix gera um código de teste com prefixo `SIMULADO-PIX-BOSSA`.
- **Webhook de pagamento.** A rota `app/api/pagamentos/webhook/route.ts` foi testada só com eventos simulados. Confirmar idempotência e assinatura antes de ativar.
- **Melhor Envio.** Adaptador criado, não conectado. O rastreio fica como "ainda não disponível" até lá.
- **Google e Meta Ads.** Adaptadores criados, não conectados e desligados por padrão.

## 4. O que foi testado (estado atual do branch)

Versão testada: commit `926315b`, em build de produção (`next build` e `next start`), na prévia local, com navegador automatizado (Chromium). Os commits posteriores só mexem na documentação e no `.env.example`. O celular foi simulado: não houve teste em iPhone físico nem no Safari.

- `tsc --noEmit` sem erros.
- Testes unitários: 1.379 em 115 arquivos, todos passando.
- Banco: migrações 0001 e 0002 aplicadas em ordem num Postgres 16 local descartável, com stubs de `auth`. Suite de isolamento `supabase/tests/rls_isolamento.sql`: 100 verificações ok, nenhuma falha. (Rodada do refazer; o SQL não mudou desde então. O que as correções acrescentaram e ainda não está nas migrações está em `docs/ARQUITETURA.md`.)
- **Capturas.** 63 telas em sete tamanhos (320 × 568, 390 × 844, 768 × 1024, 1024 × 600, 1100 × 800, 1440 × 900 e 1920 × 1080): 441 capturas, nenhuma com rolagem horizontal. Comparadas uma a uma com a rodada anterior, só mudaram a abertura em 320, 390 e 768 px e a prévia dela no painel.
- **Varredura.** 274 páginas abertas com a conta de cada perfil (27 públicas, 8 da conta do cliente, 192 da gestão, 10 da expedição e 37 do estúdio): nenhuma com resposta de erro, erro no console, imagem quebrada, foto sem texto alternativo ou título principal faltando ou repetido. A gestão foi varrida inteira, sem link por visitar. As 12 fotos da expedição que abrem em outra aba são arquivos de imagem, não páginas, e ficaram fora da conta.
- **Contraste.** 1.698 textos em 20 páginas e duas larguras: nenhum abaixo de 4,5:1 (texto normal) ou 3:1 (texto grande).
- **Foco e zoom.** 114 paradas do Tab em sete páginas, todas com anel visível. Zoom de 200% e de 400% sem rolagem horizontal em 20 páginas.
- **Acesso por perfil.** 40 endereços internos pedidos com cada conta: cliente e visitante não abrem nenhum; a expedição abre os 4 dela; o estúdio, 12; a gestão, 28. A foto da expedição responde 404 para cliente, estúdio e visitante.
- **Roteiros por área.** Os roteiros de fechamento das seis frentes da terceira rodada foram repetidos nesta versão, cada frente com servidor próprio: 72 roteiros (gestão 9, compra 5, abertura e look 21, conta 14, loja 12 e estúdio 11), com o mesmo resultado da versão unida anterior, fora a medida da abertura em pé, que mudou como esperado. Duas ressalvas, as duas dos roteiros e não da loja: o roteiro `e4` da gestão ainda espera o botão "Pedir aprovação" ligado antes de o período ser informado, e as versões adaptadas dele (`e4u` e `e4p`) passaram; o roteiro da grade cheia da conta acusou o atalho do Bento sobre um nome de peça em 390 × 844 enquanto o pacote da Cloudflare era compilado na mesma máquina, e passou nas três repetições feitas depois, sem carga.
- **Abertura e look.** Gravações em 1440 e 390 px, mais a versão com movimento reduzido. No look, o arrasto lateral troca a composição e o vertical continua rolando a página. Tocar em um número só consulta a peça; escolher o tamanho mantém a peça; o "+" inclui a bolsa e o total vai a R$ 438,00; o tamanho esgotado fica à mostra para o aviso de reposição; troca de M para G e sacola com as duas linhas.
- **Conta.** Cadastro com código (código errado, reenvio depois de 60 segundos, código antigo recusado, código novo aceito) com volta ao checkout e a sacola guardada. Recuperação de senha por código: senha antiga recusada, senha nova aceita, favorito mantido. E-mail sem conta vê a mesma tela e o código dele não troca nada.
- **Compra.** Quatro compras de teste com pagamento simulado: uma aprovada e entregue, uma aprovada e em transporte, uma com o Pix vencido ("Nada foi cobrado" e "Tentar de novo") e uma recusada, retomada pelo "Tentar de novo", aprovada e enviada. Repetir a mesma sacola logo depois de pagar mostra o aviso do pedido já pago antes de criar outro. Na página da peça, o tamanho esgotado aparece riscado, pode ser tocado e troca "Adicionar à sacola" por "Avisar quando voltar". CEP inválido e frete indisponível fora da área de entrega mostram a mensagem certa. Pagamento com valor diferente do total, recusa e falha do provedor estão nos roteiros da área de compra.
- **Operação.** Expedição completa de três pedidos (conferência, fotos, caixa aberta, lacre, rastreio e liberação) e entrega de um. Num pedido ainda em separação, "Liberar expedição" fica desligado e lista o que falta; a consulta às fotos fica registrada com nome e hora.
- **Atendimento.** Mensagem com protocolo, resposta da equipe visível ao cliente e pedido de outra conta sem dados expostos.
- **Bento.** Abre e fecha pelo teclado, encaminha à equipe, recusa senha e cartão, fica feliz com a peça na sacola e entusiasmado no pagamento aprovado.
- **Rede lenta (celular simulado, servidor local).** 4G lenta (1,6 Mbps): primeira pintura em 0,8 a 1,0 s e página inteira em 4,7 a 5,8 s. 3G (400 kbps): 2,3 a 2,4 s e 14 a 23 s. Deslocamento de layout: até 0,001.

Não executado: Safari e iPhone físico, entrada com Google, e-mail real, pagamento e reembolso reais, frete e rastreio reais, banco em projeto Supabase, geração, publicação e campanha reais, e a medição de velocidade no domínio.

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
- **Nitidez.** As fotos vêm das imagens do guia, ampliadas. No celular (tela 3x) e em 1440 px todas têm pontos suficientes para a tela. Num monitor de 1920 px com densidade 2x, quatro ficam abaixo: relógio (72% dos pontos da tela), perfume café (66%), faixa "A Bossa" (83%) e detalhe da calça (78%). Só fotos originais maiores resolvem.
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

Fechados no refazer visual: recuperação de senha por código, expressão entusiasmada do Bento na confirmação do pedido, conversa do Bento que encaminha ao formulário de atendimento, erros do estúdio apontados no campo certo e histórico de campanha em reais.

| ID | Situação | Requisito | Motivo ou o que falta |
|----|----------|-----------|-----------------------|
| HOM-13 | feito | Enquadramento por tela de cada foto do herói | O editor da vitrine tem o recorte por tela, para computador e celular, com prévia antes de publicar. Refazer os recortes quando as fotos definitivas entrarem. |
| HOM-27 | feito | Celular: painel inferior expansível mantendo a referência da foto | No celular, "Neste look" é uma folha inferior que se expande e mantém a foto do look visível acima. |
| SAC-11 | feito | Sacola local se une à conta ao entrar, sem linhas duplicadas | A sacola fica guardada na conta (`/api/sacola`), une-se à do navegador pela maior quantidade e cada linha do navegador tem dono: a de outra conta nunca aparece. |
| SAC-15 | parcial | Item com preço alterado: destacar a diferença antes de seguir | Feito: a diferença aparece em `role=alert` por item, e Finalizar vira "Aceitar novos preços". Falta o status de preço alterado no pedido. |
| 22.4 | feito | Sessões revogáveis | Sessões no servidor, encerrar uma ou todas, e a gestão encerra as da equipe. Trocar ou recuperar a senha encerra as outras sessões. |
| CAD-19 | parcial | Teste de aceite do cadastro por código | Código expirado e código novo: coberto por teste unitário em `tests/unit/vitrine-checkout-rules.test.ts`. Falta a verificação com e-mail real (seção 1, item 6). |
| OPE-35 | parcial | Acompanhar divergências, pagamentos pendentes e falhas de comunicação | Painel "Pagamentos e comunicação" com Pix aguardando e avisos de pagamento com erro. Falta revisar o restante do requisito. |
| P-29 | não se aplica | Vitrine: editar textos por tela | Os campos de título e texto de apoio da abertura foram retirados: a abertura do guia não tem texto sobre as peças. |
| P-34 | feito | Look: confirmar a versão móvel antes de publicar | A conferência do celular vale por publicação, é validada no servidor e há prévia em `/admin/vitrine/previa`. |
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

Depois de ver a versão publicada (commit `ad07b3e`), Davi pediu o site refeito inteiro conforme o PDF. O refazer está nos commits seguintes do branch: a primeira entrega termina em `3f6934a`, e as correções da seção 9 vêm depois, até a versão testada `926315b`. Nada foi publicado: o domínio continua com a versão `ad07b3e`, e publicar exige a autorização expressa de Davi.

Entrega:

- Relatório: documento "Relatório do refazer visual da Bossa", no projeto de Davi no Claude, com a tabela das 18 telas, o roteiro T01 a T10, o que mudou depois da primeira entrega, as decisões tomadas e as pendências.
- Arquivos do projeto, em `bossa/refazer/`: `comparacoes` (18 folhas com a referência do guia, o estado anterior e o resultado, em computador e celular), `capturas` (35 folhas com as 63 telas em sete tamanhos), `gravacoes` (abertura, look e compra em MP4), `evidencias` (cenas da abertura e a comparação do blazer a 60% e a 76% da largura no celular) e `comparacoes_antes_e_depois.pdf` (as 18 comparações em formato de celular). Todos foram refeitos a partir da versão `926315b`.

O que mudou, por área:

- Abertura com fotografia: uma peça por cena (blazer, relógio, perfume e bolsa) sobre BOSSA, pausa entre o relógio e o perfume e versão com movimento reduzido.
- Faixa "A Bossa", look com números sobre as peças e painel "Neste look", rodapé com a marca grande e as bandeiras.
- Menu B, busca em painel, catálogo sem marcadores e página da peça com a foto inteira na primeira tela.
- Sacola lateral, sacola, checkout em três etapas, entrada, cadastro e recuperação com código, e-mail de confirmação e Minha conta.
- Páginas institucionais, 404 com o cabeçalho da loja e Bento com as cinco expressões do guia.
- Painel de gestão, expedição em etapas e estúdio de conteúdo (criação automática, revisão, editor, biblioteca, calendário, aprovações e campanhas).

Decisões onde o texto do guia e as imagens de referência não coincidem (minhas, sujeitas à revisão de Davi): botões principais e nomes de produto em serifa; blazer da abertura em 74% da altura útil no computador e, em pé, até 60% da largura no celular e 52% no tablet (a terceira rodada chegou a pôr 76% para a peça ocupar mais da tela, mas aí o blazer cobria O, S e S e só sobravam B e A; o guia pede "uma peça diante do nome da marca", então o nome legível venceu e sobra marfim abaixo da peça nos celulares altos); Bodoni Moda no lugar da Didot; checkout em três etapas com o visual da opção A; assinatura do mascote só "Bento"; estúdio com "Criação automática" no menu; contador do look "02 / 03".

Limites que permanecem:

- As fotos saem das imagens do próprio guia, ampliadas. São provisórias (seção 5).
- A fonte Didot precisa de licença confirmada.
- Para publicar no plano gratuito da Cloudflare, as fotos (cerca de 8 MB) precisam de um espaço KV, porque o Worker aceita no máximo 3 MiB. Criar esse espaço também depende da autorização de Davi.

## 9. Correções depois da conferência independente

Depois da entrega do refazer (`3f6934a`), revisores independentes conferiram a loja contra o guia. A composição visual foi confirmada; os ajustes pedidos eram de comportamento. Três rodadas de correção entraram no branch, sempre com teste antes da correção e nova conferência independente das duas primeiras. A terceira ainda não passou por conferência independente: foi conferida com os roteiros de cada frente e as provas de ponta a ponta da seção 4, e a conferência dela abre a próxima rodada.

O que as rodadas mudaram, em resumo:

- **Textos e links pelo painel.** Textos institucionais, perguntas, políticas, links do rodapé e modelos de e-mail com rascunho, publicação e restauração. Enquanto um canal não tem endereço, a loja não mostra link vazio.
- **Acesso da equipe.** Verificação em duas etapas, limites por endereço, sessões que a gestão encerra, alertas de acesso e guarda de acesso em cada página interna.
- **Pedido e expedição.** Cada situação só oferece as ações que cabem; contestação de cobrança com retenção da expedição; devolução e troca por protocolo, com estoque reposto uma vez; fotos com versões anteriores e relatório da expedição.
- **Pagamento.** Valor diferente do total espera a decisão da gestão (aceitar ou devolver) e não vence; cancelar pede o encerramento da cobrança ao provedor; Pix e reserva de estoque valem os mesmos 30 minutos; a mesma sacola paga há menos de 24 horas pede confirmação.
- **Conta e sacola.** A sacola do navegador tem dono e nunca mostra a de outra conta; a devolução só conclui com o dinheiro registrado; envio repetido não duplica protocolo.
- **Estoque e financeiro.** Salvar a peça só muda a variação alterada e cada mudança vira movimento com motivo; o lucro usa custo e despesa do dia da venda; a venda vale o que entrou e foi aceito; buscas do painel por palavras em qualquer ordem.
- **Loja.** Filtros de tamanho, cor, volume e disponibilidade valem para a mesma variação; busca única; alvos de toque de 44 px nas telas de entrada.
- **Abertura e look.** Na abertura em pé a peça ocupa até 60% da largura no celular e 52% no tablet, para o nome BOSSA continuar legível atrás dela; no look, tocar em um número só consulta a peça, e a opção esgotada oferece o aviso de reposição; publicar confere a versão que a tela mostrou.
- **Estúdio.** A rejeição vale para a versão que está na tela; "Publicado" só com a confirmação do canal; enquadramento por formato; pedido de verba com período e total máximo, que o estúdio pode retirar até a decisão.
- **Gestão.** A Visão geral guarda as três linhas do guia em "Para resolver hoje"; as outras pendências ficam em Avisos e no sino.

### 9.1 O que a última conferência achou e continua aberto

Nada disto aparece para quem compra na loja de demonstração; pesa na operação real. Está na fila da próxima rodada.

| Gravidade | Área | O que acontece |
|-----------|------|----------------|
| Alta | Troca | A troca concluída repõe a peça devolvida, mas a peça nova enviada não sai do estoque. Até a correção, a saída precisa ser lançada à mão em Estoque. |
| Importante | Estorno | Pedido estornado por inteiro continua "Em conciliação" e oferece "Liberar para expedição", que o servidor recusa. |
| Importante | Expedição | A conta da expedição vê valores de devolução no protocolo e no histórico do pedido. |
| Importante | Relatórios | O indicador de 7 dias conta 168 horas corridas; o gráfico, a tabela e o CSV contam 7 dias de calendário. Os números podem não bater. |
| Importante | Lucro | Estorno depois de envio parcial devolve ao lucro o custo de todas as peças, e não só o das que voltaram ao estoque. |
| Importante | Conciliação | Todo estorno total vira a divergência "Estornado sem identificador de estorno", sem campo para informar o identificador. |
| Importante | Acesso | Falta o limite por conta para a senha e o código da equipe (seção 2). |
| Importante | Textos | Duas abas publicando textos ou modelos de e-mail: a segunda sobrescreve a primeira sem aviso (a abertura e os looks já conferem a versão). |
| Importante | E-mails | As mensagens de troca e devolução ainda não têm modelo editável. |
| Importante | Textos | A tela de recuperar acesso mostra o e-mail de atendimento antigo, e `/llms.txt` descreve as políticas como rascunho. |
| Menor | Layout | Palavra muito longa e sem espaço num título, política ou pergunta alarga a página. |
| Menor | Acesso | No celular, o Bento cobre a sexta caixa do código em `/verificacao`; o modo de código de recuperação mantém textos do aplicativo; a lista de alertas mostra cinco e não deixa marcar como visto. |
| Menor | Estoque | A busca em Avisos de reposição não combina palavras da peça e da opção. |
| Menor | Abertura | Em celular alto sobra marfim abaixo da peça (cerca de metade da tela em 390 × 844; no Safari, com as barras, perto de 40%). A alternativa testada, blazer a 76% da largura, cobria O, S e S de BOSSA; ficou o nome legível. |

### 9.2 O que ainda não foi feito e o guia pede

- Expedição: entrega local sem código de rastreio, foto da proteção de embalagem por peça, telefone do cliente no pedido, divisão do volume por unidade, histórico da expedição sem valores e e-mail de retirada.
- Estoque e financeiro: extrato de movimentos por variação, restauração de cupons e de configurações, conciliação com repasses do provedor.
- Listas do painel: filtros, páginas e estado vazio em Financeiro (por produto, lançamentos e conciliação), Promoções, Atendimento, Relatórios, Expedição e Qualidade.
- Fotos: recorte no envio, autorização de uso e conferência de dimensões; miniaturas do criativo na fila de verbas ainda mostram a foto inteira.
- Catálogo: rascunho e prévia da peça antes de publicar; alertas de preço e de sacola; avaliações verificadas.
- Atendimento: conversa em sequência e papel próprio de atendimento.
- Conta: durante a conferência de um pagamento, a página do pedido ainda mostra "Comprar novamente" e o formulário de cancelamento.
- Busca da loja: palavra que só existe na descrição não encontra a peça; para isso existe o campo "Palavras de busca" no cadastro.

