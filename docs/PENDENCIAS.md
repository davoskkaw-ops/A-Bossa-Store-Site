# Pendências

Este documento lista o que **não** está pronto para produção, o que depende de uma decisão ou autorização de Davi, e o que foi testado. Atualize-o quando uma pendência for resolvida.

Regra de base: nada é publicado, nenhum DNS é alterado, nenhum dado é excluído, nenhum serviço é contratado e nenhuma despesa é gerada sem autorização expressa.

## 1. Depende de autorização ou decisão de Davi

| # | Item | O que é preciso |
|---|------|-----------------|
| 1 | Publicação em abossastore.com.br | O domínio está ligado ao Worker `bossa-site`, na Cloudflare, e ainda mostra a versão anterior (commit `ad07b3e`), rejeitada por Davi. A versão refeita está só no branch. Publicar exige nova autorização expressa. |
| 2 | Hospedagem na Cloudflare | Plano gratuito. O script do Worker tem limite de 3 MiB e as fotos somam cerca de 8 MB: para publicar, as fotos vão para um espaço de arquivos gratuito (Workers KV), que ainda não existe. Criar esse espaço também exige autorização. O pacote de publicação já está montado e foi testado localmente, sem envio (`docs/CLOUDFLARE.md`, seção "Loja pública com as fotos no KV"). A Vercel não é usada. |
| 3 | Banco de dados real (Supabase) | Hoje os dados ficam em memória, na prévia. As migrações 0001 e 0002 se aplicam em ordem num Postgres local, mas **não foram aplicadas a nenhum projeto**. Criar o projeto pode gerar custo. |
| 4 | Armazenamento de fotos da expedição | Em produção, a liberação de volume com foto fica bloqueada até existir um serviço de armazenamento de imagens. Contratar esse serviço exige autorização. |
| 5 | Mercado Pago (Pix e cartão) | Sem credenciais. A integração real não foi testada. Ver seção 3. |
| 6 | Envio de e-mail | Nada é enviado. Os códigos do cadastro e da nova senha só funcionam na prévia local, onde aparecem na tela (`BOSSA_PREVIEW_MOSTRAR_CODIGO=1`). No site público de demonstração, quem esquece a senha depende do atendimento. Os modelos "Confirme seu e-mail" e "Crie uma nova senha" existem (`lib/services/verificacao-email.ts`), sem provedor ligado. Ligar um provedor exige escolha e pode gerar custo. |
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

Versão testada: commit `3f6934a`, em build de produção (`next build` e `next start`), na prévia local, com navegador automatizado (Chromium). O celular foi simulado: não houve teste em iPhone físico nem no Safari.

- `tsc --noEmit` sem erros.
- Testes unitários: 433 em 34 arquivos, todos passando.
- Banco: migrações 0001 e 0002 aplicadas em ordem num Postgres 16 local descartável, com stubs de `auth`. Suite de isolamento `supabase/tests/rls_isolamento.sql`: 100 verificações ok, nenhuma falha. (Rodada anterior; o SQL não mudou.)
- **Capturas.** 63 telas em sete tamanhos (320 × 568, 390 × 844, 768 × 1024, 1024 × 600, 1100 × 800, 1440 × 900 e 1920 × 1080): 441 capturas, nenhuma com rolagem horizontal.
- **Varredura.** 178 páginas (27 públicas, 10 da conta, 96 da gestão, 9 da expedição e 36 do estúdio): nenhuma com erro de resposta, erro no console, imagem quebrada, foto sem texto alternativo, desenho no lugar de foto ou controle sem nome.
- **Contraste.** 1.897 textos em 20 páginas e duas larguras: nenhum abaixo de 4,5:1 (texto normal) ou 3:1 (texto grande).
- **Foco e zoom.** 114 paradas do Tab em sete páginas, todas com anel visível. Zoom de 200% e de 400% sem rolagem horizontal em 20 páginas.
- **Abertura e look.** Gravações em 1440 e 390 px, mais a versão com movimento reduzido. No look, o arrasto lateral troca a composição e o vertical continua rolando a página. Números 1 e 3, uma peça só, bolsa incluída e retirada, troca de tamanho de M para G, total de R$ 438,00 e sacola com as duas linhas.
- **Conta.** Cadastro com código (código errado, reenvio depois de 60 segundos, código antigo recusado, código novo aceito) com volta ao checkout e a sacola guardada. Recuperação de senha por código: senha antiga recusada, senha nova aceita, favorito mantido. E-mail sem conta vê a mesma tela e o código dele não troca nada.
- **Compra.** Três compras de teste com Pix simulado: uma aprovada e entregue, uma aprovada e em transporte, uma com o Pix vencido. Uma quarta com pagamento recusado. CEP inválido e frete indisponível fora da área de entrega mostram a mensagem certa.
- **Operação.** Expedição completa de dois pedidos (conferência, fotos, caixa aberta, lacre, rastreio e liberação). Num pedido em separação, "Liberar expedição" fica desligado e lista o que falta.
- **Atendimento.** Mensagem com protocolo, resposta da equipe visível ao cliente e pedido de outra conta sem dados expostos.
- **Bento.** Abre e fecha pelo teclado, encaminha à equipe, recusa senha e cartão, fica feliz com a peça na sacola e entusiasmado no pagamento aprovado.
- **Rede lenta (celular simulado, servidor local).** 4G lenta (1,6 Mbps): primeira pintura em 1,1 a 1,2 s e página inteira em cerca de 6 s. 3G (400 kbps): 2,6 a 4,1 s e 15 a 22 s. Deslocamento de layout: zero.

Não executado: Safari e iPhone físico, entrada com Google, e-mail real, pagamento e reembolso reais, frete e rastreio reais, banco em projeto Supabase, geração, publicação e campanha reais, e a medição de velocidade no domínio. No navegador, nesta rodada, não foram repetidos: cupom expirado, clique duplo, confirmação repetida, edição e restauração da vitrine e reenvio de foto na expedição. Essas regras seguem cobertas por teste unitário.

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
| HOM-13 | parcial | Enquadramento por tela de cada foto do herói | O editor da vitrine tem o recorte por tela, em porcentagem, para computador e celular. Ajustado para as fotos do guia; refazer quando as fotos definitivas entrarem. |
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

Depois de ver a versão publicada (commit `ad07b3e`), Davi pediu o site refeito inteiro conforme o PDF. O refazer está nos commits seguintes do branch e termina em `3f6934a`. Nada foi publicado: o domínio continua com a versão `ad07b3e`, e publicar exige a autorização expressa de Davi.

Entrega:

- Relatório: documento "Relatório do refazer visual da Bossa", no projeto de Davi no Claude, com a tabela das 18 telas, o roteiro T01 a T10, as decisões tomadas e as pendências.
- Arquivos do projeto, em `bossa/refazer/`: `comparacoes` (18 folhas com a referência do guia, o estado anterior e o resultado, em computador e celular), `capturas` (35 folhas com as 63 telas em sete tamanhos), `gravacoes` (abertura, look e compra em MP4) e `evidencias` (cenas da abertura).

O que mudou, por área:

- Abertura com fotografia: uma peça por cena (blazer, relógio, perfume e bolsa) sobre BOSSA, pausa entre o relógio e o perfume e versão com movimento reduzido.
- Faixa "A Bossa", look com números sobre as peças e painel "Neste look", rodapé com a marca grande e as bandeiras.
- Menu B, busca em painel, catálogo sem marcadores e página da peça com a foto inteira na primeira tela.
- Sacola lateral, sacola, checkout em três etapas, entrada, cadastro e recuperação com código, e-mail de confirmação e Minha conta.
- Páginas institucionais, 404 com o cabeçalho da loja e Bento com as cinco expressões do guia.
- Painel de gestão, expedição em etapas e estúdio de conteúdo (criação automática, revisão, editor, biblioteca, calendário, aprovações e campanhas).

Decisões onde o texto do guia e as imagens de referência não coincidem (minhas, sujeitas à revisão de Davi): botões principais e nomes de produto em serifa; blazer da abertura em 74% da altura útil e no máximo 60% da largura no celular; Bodoni Moda no lugar da Didot; checkout em três etapas com o visual da opção A; assinatura do mascote só "Bento"; estúdio com "Criação automática" no menu; contador do look "02 / 03".

Limites que permanecem:

- As fotos saem das imagens do próprio guia, ampliadas. São provisórias (seção 5).
- A fonte Didot precisa de licença confirmada.
- Para publicar no plano gratuito da Cloudflare, as fotos (cerca de 8 MB) precisam de um espaço KV, porque o Worker aceita no máximo 3 MiB. Criar esse espaço também depende da autorização de Davi.
