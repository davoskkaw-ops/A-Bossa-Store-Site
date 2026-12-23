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
- Isolamento de acesso no banco (RLS): `supabase/tests/rls_isolamento.sql`, 36 verificações, rodadas num Postgres 16 local descartável com stubs de `auth`. Corrigidas três falhas do rascunho: o estúdio podia ativar campanha e alterar a verba, variantes de produto em rascunho vazavam para o público, e a expedição podia liberar envio sem conferência e fotos.
- Varredura responsiva em 320, 390, 768, 1440 e 1920 px em 14 páginas: sem rolagem horizontal, sem imagem quebrada, um `h1` por página. Erro de console só na página 404, esperado.

## 5. Pendências visuais conhecidas

- As silhuetas de produto são simples. Algumas peças (como o blazer) parecem camisa. Substituir por fotos reais.
- Na home, a rolagem do herói tem um espaço vazio entre as etapas. Revisar a altura da sequência fixa.
- O mascote Bento fica sobre parte do texto no celular, no canto inferior direito. Recuo de 72 px no celular (até 640 px) aplicado e atalho oculto em checkout e pedido. Falta confirmar em 390 px no navegador.

## 6. Como rodar a prévia

```bash
npm install
npm run build
BOSSA_PREVIEW=1 npm run start -- -p 3100
```

Contas de demonstração (somente local): `cliente@demo.bossa.local`, `gestao@demo.bossa.local`, `expedicao@demo.bossa.local`, `estudio@demo.bossa.local`. Senha: `bossa-dev-2026`.
