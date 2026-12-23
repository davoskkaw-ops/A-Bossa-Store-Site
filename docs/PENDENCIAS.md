# Pendências

Este documento lista o que **não** está pronto para produção, o que depende de uma decisão ou autorização da Davi, e o que foi testado. Atualize-o quando uma pendência for resolvida.

Regra de base: nada é publicado, nenhum DNS é alterado, nenhum dado é excluído, nenhum serviço é contratado e nenhuma despesa é gerada sem autorização expressa.

## 1. Depende de autorização ou decisão da Davi

| # | Item | O que é preciso |
|---|------|-----------------|
| 1 | Publicação em abossastore.com.br | A Davi autorizou DNS e publicação depois que a prévia estiver verificada. Falta a publicação em si, feita depois da revisão final. |
| 2 | Banco de dados real (Supabase) | Hoje os dados ficam em memória, na prévia. O schema está em `supabase/migrations/0001_init.sql`, mas **não foi aplicado**. Criar o projeto pode gerar custo: depende de autorização. |
| 3 | Hospedagem (Vercel) | A conta lista nenhum projeto. Um plano pago ou um projeto novo exige autorização. |
| 4 | Mercado Pago (Pix e cartão) | Sem credenciais. A integração real não foi testada. Ver seção 3. |
| 5 | Google Ads e Meta Ads | Sem conexão. Ativar anúncio gera gasto: só com autorização expressa e verba definida. Os fluxos estão atrás de `ADS_ENABLED=false`. |
| 6 | Instagram, TikTok e Melhor Envio | Sem conexão. Publicação em redes exige `PUBLISH_ENABLED=true` e autorização. |
| 7 | Fotos editoriais | As imagens de produto ainda são silhuetas SVG provisórias (`data-placeholder="true"`). A busca de fotos livres no Unsplash ficou pendente: o acesso pediu permissão e não foi concedido enquanto você dormia. Falta sua autorização para buscar e baixar as imagens (ou que você envie as fotos pelo painel). Não há foto baixada no repositório. |
| 8 | Dados da marca | Perfis de redes sociais, número de WhatsApp, CNPJ e textos legais estão como "a confirmar". |
| 9 | Fonte | O guia pede Didot. A prévia usa Bodoni Moda, por ser uma fonte aberta. Confirmar se há licença para a Didot. |
| 10 | Frete | Entrega local no Recife a R$ 12,00 (provisório). Entrega para fora de Recife aparece como indisponível. Definir a tabela real e se haverá frete grátis a partir de um valor. |
| 11 | Desconto no Pix | Está em 0%. Definir o percentual, se houver. |

## 2. Pendências técnicas que eu registro e que faltam para produção

- **Persistência real.** O estado vive na memória do servidor. Em produção, a aplicação recusa iniciar sem `BOSSA_PREVIEW=1`. Falta conectar o repositório ao Supabase e aplicar as políticas de RLS. A função de reserva e baixa de estoque ficou como TODO no SQL.
- **Autenticação de admin.** Falta 2FA para os painéis de gestão e de estúdio. Falta limitação de tentativas de login (rate limiting).
- **Cadastro.** O telefone não é guardado no cadastro. O CPF não é coletado.
- **Upload de fotos.** O painel mostra os campos, mas o envio de arquivos não está implementado.
- **Pix.** O código copia e cola aparece, mas o QR Code não é exibido.
- **Login com Google.** O botão está desabilitado. Apple não foi incluído.
- **Orçamento de campanha.** Autorizar verba exige o papel de gestão. O papel de estúdio sozinho não basta.
- **Revisão jurídica e LGPD.** Os textos de políticas precisam de revisão de advogado antes do ar.
- **Assinatura de webhook.** O formato de assinatura usado é `sha256=` (HMAC do corpo bruto). A Mercado Pago usa `x-signature`. Confirmar o formato na documentação antes de ativar.

## 3. Integrações não testadas de ponta a ponta

- **Mercado Pago (live).** O código de criação de Pix chama `api.mercadopago.com/v1/payments`, mas **não foi testado com credenciais reais**. Em modo simulado, o Pix gera um código de teste com prefixo `SIMULADO-PIX-BOSSA`.
- **Webhook de pagamento.** A rota `app/api/pagamentos/webhook/route.ts` foi testada só com eventos simulados. Confirmar idempotência e a assinatura antes de ativar.
- **Melhor Envio.** Adaptador criado, não conectado. Rastreio fica como "ainda não disponível" até lá.
- **Google e Meta Ads.** Adaptadores criados, não conectados e desligados por padrão.

## 4. O que foi testado nesta entrega

- Checagem de tipos (`tsc --noEmit`) sem erros.
- 243 testes unitários passando (19 arquivos). Cobrem: dinheiro em centavos, CPF, CEP, frete, cupom, estoque, reserva, pedidos, expedição, catálogo e busca, Bento, conteúdo (incluindo pausa, editor de versões e fila), campanhas, integrações e simulação de pagamento.
- Build de produção concluído, com 48 rotas.
- Compra de ponta a ponta na prévia: cadastro de cliente, sacola, checkout em três etapas, geração de Pix, página do pedido, simulação de aprovação (status muda para "Pagamento aprovado"), e o pedido aparece no painel de gestão.
- Permissões: cliente sem login é enviado para `/entrar`. Papel de estúdio é bloqueado em `/admin`.
- Sem erros de console nas páginas percorridas.
- Revisão visual em 390 px e 1440 px: home com rolagem, produto, painel de gestão.
- Isolamento de acesso no banco (RLS): `supabase/tests/rls_isolamento.sql`, 32 verificações, rodadas num Postgres 16 local descartável com stubs de `auth`. Corrigidas três falhas do rascunho: o estúdio podia ativar campanha e alterar a verba, variantes de produto em rascunho vazavam para o público, e a expedição podia liberar envio sem conferência e fotos.
- Varredura responsiva em 320, 390, 768, 1440 e 1920 px em 14 páginas: sem rolagem horizontal, sem imagem quebrada, um `h1` por página. Erro de console só na página 404, esperado.

- Fusão das quatro frentes de implementação. Depois da fusão: `tsc` sem erros, 310 testes unitários em 25 arquivos passando, e as 32 verificações de RLS passando no banco local.
- Build da prévia com `BOSSA_PREVIEW=1`. Sem essa variável o build falha de propósito, porque a produção recusa o armazenamento em memória.
- Fluxo do look (T03): camisa M mais bolsa somam R$ 438,00 na sacola; removendo a bolsa, sobra só a camisa M em R$ 189,00.
- Sequência da abertura (T02): os quatro momentos aparecem em ordem (blazer, relógio, perfume, bolsa) e a posição de rolagem decide o item, nos dois sentidos.

## 5. Pendências visuais conhecidas

- As imagens de produto ainda são silhuetas simples. Algumas peças (como o blazer) lembram camisa. A troca por fotos reais depende da seção 1, item 7.
- A rolagem do herói foi corrigida na frente de vitrine (sem espaço vazio entre as etapas), mas a revisão visual final ainda deve ser feita com as fotos reais.
- O mascote Bento sobre o texto no celular não foi reverificado depois da fusão.

## 6. Como rodar a prévia

```bash
npm install
BOSSA_PREVIEW=1 npm run build
BOSSA_PREVIEW=1 npm run start -- -p 3100
```

Contas de demonstração (somente local): `cliente@demo.bossa.local`, `gestao@demo.bossa.local`, `expedicao@demo.bossa.local`, `estudio@demo.bossa.local`. Senha: `bossa-dev-2026`.

## 7. Lacunas da auditoria que continuam abertas

A auditoria contra o guia encontrou 133 lacunas que se fecham sem serviço externo. Foram fechadas 95, 25 ficaram parciais e 13 não foram feitas. A lista abaixo traz as 38 que faltam, com o motivo. Os itens que dependem de serviço externo, autorização ou decisão sua não entram aqui: estão nas seções 1 e 2.

| ID | Situação | Requisito | Motivo ou o que falta |
|----|----------|-----------|-----------------------|
| HOM-13 | não feito | Equipe controla o enquadramento por tela (computador e celular) de cada foto | Não implementado nesta rodada: falta o campo de enquadramento por breakpoint em HeroMoment (types.ts), no HeroEditor e na aplicação em HeroSequence. As imagens atuais são ilustrações SVG, então o ajus |
| HOM-27 | parcial | Celular: painel inferior expansível mantendo a referência da foto | No celular, o palco do look fica sticky (top 84px) enquanto o painel rola abaixo. O painel não virou folha inferior expansível: segue o layout atual. |
| SAC-11 | parcial | Sacola local se une à conta ao entrar, sem linhas duplicadas | Feito: mergeLines em lib/domain/cart.ts (soma por produto e variante, teto de estoque, descarta sem estoque), com testes. Não feito: a sacola não é gravada em UserAccount nem enviada em app/actions/au |
| SAC-15 | parcial | Item com preço alterado: destacar a diferença antes de seguir | Feito: CartLine.unitPriceCents gravado ao adicionar; CartReview mostra antes e depois em role=alert por item e troca Finalizar por 'Aceitar novos preços' até a confirmação. Não feito: status 'preco_al |
| 22.4 | parcial | Sessões revogáveis (encerrar uma sessão ou todas, e desativar conta sem apagá-la) | Feito: sid no token, sessões no servidor (tabela sessoes na migração 0001 e sessions no estado), revogação da sessão atual no logout, encerrar uma sessão ou todas (SessionsPanel em Dados e segurança), |
| CAD-11 | não feito | Código com validade curta | Não alterado por instrução: o cadastro por código de e-mail depende de serviço de e-mail, que não está ligado. Deixado como estava. |
| CAD-12 | não feito | Permitir colar o código de verificação | Não alterado por instrução: depende do fluxo de cadastro por código de e-mail (serviço de e-mail não ligado). |
| CAD-13 | não feito | Corrigir o endereço de e-mail antes de validar | Não alterado por instrução: depende do fluxo de cadastro por código de e-mail (serviço de e-mail não ligado). |
| CAD-14 | não feito | Reenviar o código com intervalo | Não alterado por instrução: depende do fluxo de cadastro por código de e-mail (serviço de e-mail não ligado). |
| CAD-15 | não feito | Limitar tentativas de validação do código | Não alterado por instrução: depende do fluxo de cadastro por código de e-mail (serviço de e-mail não ligado). |
| CAD-16 | não feito | Invalidar códigos anteriores após reenvio ou uso | Não alterado por instrução: depende do fluxo de cadastro por código de e-mail (serviço de e-mail não ligado). |
| CAD-19 | não feito | Teste de aceite: código expirado falha na primeira vez; novo código valida uma única vez; a compra c | Teste de aceite do cadastro por código de e-mail. Depende de serviço de e-mail, que não está ligado. |
| OPE-35 | parcial | Acompanhar divergências, pagamentos pendentes e falhas de comunicação | Painel 'Pagamentos e comunicação' com Pix aguardando, avisos de pagamento com erro (assinatura, formato, moeda, consulta falha, aviso sem pedido, gravados em auditoria pela rota do webhook) e últimos  |
| P-29 | parcial | Vitrine: editar textos por tela | HeroMoment ganhou title e subtitle, editáveis no HeroEditor e salvos por salvarVitrine. A vitrine pública (HeroSequence) ainda não exibe esses textos. |
| P-34 | parcial | Look: confirma a versão móvel antes de publicar | Publicação do look exige checkbox 'versão móvel conferida' validado no servidor (salvarLook). Prévia em 390 px é uma aproximação com a ilustração do look, sem a marcação real do site. |
| P-43 | parcial | Promoções: simular total e margem antes de ativar | Simulação mostra margem = total − custo informado à mão (antes das taxas). Não soma automaticamente Product.costCents dos itens escolhidos, porque o simulador não seleciona produtos. |
| P-52 | parcial | Qualidade: verificar títulos, descrições, fotos, textos alternativos, links, endereços canônicos, ma | /admin/qualidade (auditarQualidade) verifica título, descrição, fotos, texto alternativo, placeholder, custo, peso e dimensões, slug/mapa, vínculos inativos e sobreposição de marcadores. Não verifica  |
| P-54 | parcial | Alertas de erro, integração desconectada e pedido parado | Pedido parado (mais de 3 dias na fila), pagamento em conciliação e integração não conectada aparecem em /admin/qualidade. Erros de escrita não são registrados: não há log de erros de gravação. |
| P-56 | parcial | Registro 01: abrir conferência com pedido pago, lista de itens, quantidades, cores e tamanhos, e ope | Depende de P-57. Registro atual de conferência e fotos sem volumes; a exigência de pacotes independentes não foi atendida. |
| P-57 | não feito | Registro 01: pacotes independentes quando o pedido tem mais de um volume | Trocar Packing por volumes (packages[]) altera o modelo de expedição, PackingFlow, fulfillment.ts, packing.ts e os testes de expedição existentes. Não foi feito nesta frente. Existe a tabela volumes n |
| P-60 | não feito | Registro 04: caixa fechada com lacre, código de rastreio separado, e rascunho e etapa pendente se a  | Rascunho local da foto depende de P-58 (upload e armazenamento de imagem), que não está nesta frente. |
| 22.8 | parcial | Catálogo com produto, variações e movimentos de estoque | StockMovement em StoreState e gravado em ajustarEstoque e aplicarLote. Reservas, baixas e liberações do checkout não são gravadas. Tabela movimentos_estoque no SQL 0002, não aplicada. |
| 22.10 | parcial | Look com marcadores e produtos, com ordem, enquadramento e coordenadas relativas por tela | Look.frame e LookHotspot.positions (coordenadas por formato) adicionados ao tipo, e enquadramento validado em salvarLook. Sem UI de enquadramento nem de coordenadas por formato. Tabelas looks e marcad |
| 22.14 | parcial | Identificadores próprios para cobrança, reembolso, volume, foto e rastreio | Order.estornoRef adicionado ao tipo. Os fluxos atuais não preenchem o campo, porque não há entrada de referência. Volumes e volume_id no SQL 0002, não aplicados. |
| 22.16 | parcial | Mudanças sensíveis registradas sem segredos e sem conteúdo de cartão | lib/domain/auditoria.ts: whitelist (id, status, valor, moeda), recusa cartão e segredos em qualquer nível, com testes. Constraint no SQL. Ainda não aplicada a eventos gravados, porque o código atual n |
| 22.19 | parcial | Dados privados: políticas de acesso por linha (RLS) nas tabelas expostas | SQL 0002 com RLS nas tabelas novas, revoke de custo_centavos para anon e authenticated, trigger que impede o estúdio de publicar e função de reserva. Não testado por papel em banco separado. produto_c |
| 22.20 | parcial | Tabelas expostas cobrem todas as entidades do guia (looks, cupons, vitrine, configurações, movimento | Tabelas faltantes criadas no SQL 0002 (looks, marcadores, cupons, vitrine, configurações, movimentos, mensagens, trocas, lançamentos, preferências, notificações, sessões, anexos, volumes). Não aplicad |
| T01a | não feito | Teste T01: breakpoints em 320, 390, 768, 1440 e 1920 px | Verificar breakpoints em 320, 390, 768, 1440 e 1920 px exige navegador, e isso não foi feito nesta sessão. CSS não foi alterado. |
| T04 | parcial | Teste T04: cor esgotada, nome longo, imagem ausente, erro de busca, filtro sem resultado, volta ao c | SearchPanel ganhou 'Limpar filtros', 'Voltar ao catálogo' e estado de erro com 'Tentar de novo'. A busca é local, então a nova tentativa só recalcula. Não há chamada de rede a repetir. |
| T06e | parcial | Teste T06: reembolso | Campo estornoRef no pedido. Depende da referência do provedor, que não chega aos fluxos atuais. |
| T07a | parcial | Teste T07: concorrer pela última unidade | Teste unitário com duas compras da última unidade (em memória). Função reservar_estoque com FOR UPDATE no SQL 0002, não aplicada nem testada em banco. |
| T10b | parcial | Teste T10: página 404 da marca | app/not-found.tsx criado com o mesmo conteúdo da página 404 da loja. Não confirmado no navegador. |
| 24.01 | não feito | Base: inspecionar repositório, configurar prévia e criar regras de cores, fontes, espaçamento, ícone | Não há tokens de espaçamento ou ícones em app/globals.css para documentar, e criá-los exige decisão de design. Licença da fonte depende de decisão do responsável. |
| 24.03d | parcial | Compra: pós-venda com cancelamento pelo cliente | Cancelamento pelo cliente para pedido não pago e ainda a separar (cancelarPeloCliente, mesma regra de estoque do cancelamento da gestão). Pedido pago exige estorno pelo provedor de pagamento, que não  |
| EST-03 | parcial | Criação automática com origem produto, coleção ou campanha. | Origem produto e campanha implementadas (createContentJob aceita origem e campaignId; campanha usa Campaign.productId). Origem coleção fica indisponível com aviso: o catálogo não tem modelo de coleção |
| EST-14 | parcial | Editor e assistente: escolher canal e formato; ajustar cortes, duração, capa, imagens, ordem das cen | ContentVersion ganhou texto, capa, duracaoSeg e ordemCenas. A legenda reutiliza o campo caption, sem duplicar. Ação editarVersao grava nova versão e preserva as anteriores; EditorPecaForm (cliente) mo |
| BEN-14 | parcial | O atalho é discreto e não cobre a compra. | Atalho oculto em /checkout e /pedido/* (usePathname, return null depois dos hooks). Recuo de 72 px no celular (até 640 px) aplicado. Não há barra fixa de compra no store.module.css (as linhas 933-963  |
| 24.11 | não feito | Evidências de teste: capturas de celular e computador e gravação curta da abertura, do look e da com | Capturas em 320, 390, 768, 1440 e 1920 px e gravação curta exigem o app rodando num navegador. O worktree não tem ferramenta de captura, e instalar uma dependência nova ficou fora do escopo. Versão te |

Itens que a auditoria marcou como exigindo sua autorização ou serviço externo estão em aberto por design: cadastro por código de e-mail (CAD-10 a CAD-19), Melhor Envio, Mercado Pago com cartão, anúncios e redes, e a retenção de dados.
