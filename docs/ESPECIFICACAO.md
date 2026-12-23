# Especificação resumida: Guia de criação da Bossa (24 páginas)

Fonte: `Bossa_Guia_para_Claude.pdf` (anexado na thread). Os textos do guia são a regra. Medidas, tempos e soluções técnicas são propostas ajustáveis. Valores, nomes, fotos e códigos das telas são ilustrativos.

## Marca (páginas 3 e 4)
- Cores: Marfim `#F8F4EB` (fundo), Linho `#EFE7D9` (áreas secundárias), Café `#39271F` (títulos e ações), Cacau `#564036` (leitura e detalhes).
- Tipografia: Didot nos títulos, nomes de produto e botões principais; Jost nas descrições, preços, formulários e navegação. Aproximação aprovada: Bodoni Moda + Jost.
- "Bossa" no cabeçalho e no texto. "BOSSA" só na composição monumental da abertura. Logotipo com "EST. 2026" centralizado abaixo. No rodapé: "a Bossa".
- Botões retangulares, raio 2 px. Ícones simples e consistentes. Sem degradês, linhas decorativas, pílulas, slogans, cenários 3D ou efeitos cinematográficos.
- Texto do corpo 16 px. Títulos de produto entre 32 e 48 px. Alvos de toque de 44 px. Margens de 5% no computador e 18–24 px no celular.
- Teste de aceite: catálogo, sacola, e-mail e conta lado a lado; a diferença de tom entre fundo do produto e site deve ser sutil.

## Home (páginas 4 a 8)
- Seção 01 Abertura: uma peça diante do nome BOSSA (atrás). Ao rolar, quatro produtos se revezam: 01 Roupa, 02 Relógio, 03 Perfume, 04 Acessório. A área fica em cena até o quarto item e depois libera a leitura. Ao subir, a sequência volta em ordem inversa. Transição: o produto atual sobe e perde opacidade; o próximo entra por baixo e se acomoda no centro. Sem temporizador, setas, miniaturas, indicadores ou faixas. Com movimento reduzido: trocar as imagens sem deslocamento. Primeira imagem com prioridade de carregamento. Teste: percorrer os quatro momentos nos dois sentidos, inclusive com rolagem rápida; depois, a seção editorial aparece sem prender a página.
- Seção 02 "A Bossa": fotografia editorial e um parágrafo curto. Em telas amplas, retrato e texto lado a lado. Título "A Bossa" com a proposta em poucas linhas e vínculo para "Sobre a marca".
- Seção 03 Look interativo: um look de assinatura grande, sem título sobre a imagem (sem "Explore o look"). Números 1, 2, 3 sobre as peças. Ao tocar no número 1, o modelo se desloca suavemente e abre "Neste look" à direita, destacando só a camisa (foto, preço, cor, tamanhos alinhados, botão de compra). Calça e bolsa ficam recolhidas com "+". No celular, painel inferior expansível mantendo a referência da foto. Seleção: cor com nome e amostras circulares; tamanhos em linha reta; sem tamanho selecionado por padrão; perfumes usam volume. Um item indisponível não bloqueia os outros. Movimento 300–420 ms para trocar o look, 220–300 ms para abrir o painel. Cada número também é um botão com nome para teclado e leitor de tela. Teste: escolher camisa M R$ 189 e somar bolsa R$ 249 → total R$ 438; retirar a bolsa e confirmar que só a camisa M entrou na sacola.
- Seção 04 Rodapé: quatro colunas centralizadas (Ajuda, Políticas, a Bossa, Atendimento), meios de pagamento (Visa, Mastercard, Elo, American Express, Hipercard, Pix), "Bossa" grande, "EST. 2026", copyright. Sem boleto. No celular, seções expansíveis. Nenhum link pode terminar em página vazia.

## Cabeçalho e menu (página 5)
- Esquerda: menu (três traços) e lupa. Centro: Bossa e EST. 2026. Direita: conta e sacola. Sem traço inferior.
- Menu opção B: tela cheia. Quatro destinos à esquerda (Feminino, Masculino, Complementos, Novidades) e foto editorial à direita. A foto acompanha o destino em foco. Subcategorias abrem no mesmo espaço, com "Voltar" e "Ver tudo".
- Complementos reúne relógios, perfumes e acessórios. Unissex aparece nos filtros aplicáveis com um único cadastro e o mesmo estoque.
- Busca: a lupa abre o campo e recebe o foco. Sugere produtos, marcas, categorias e termos próximos. Busca vazia: oferecer limpar filtros e voltar ao catálogo.
- Celular e teclado: abre o próximo nível sem exigir mouse; Esc fecha; o foco volta ao ícone que abriu o painel.
- Teste: abrir Complementos e depois Perfumes com toque e teclado; fechar e reabrir sem perder a posição da página.

## Catálogo (página 9)
- Duas colunas no celular; três ou quatro no computador. Nome e preço sempre visíveis. Cabeçalho com lupa, conta, sacola e EST. 2026. Guardar filtros e posição ao voltar da peça.
- Interação B+A: ao passar o cursor ou focar o cartão, revela a foto no corpo com transição curta. No toque, deslizar entre fotos e tocar para abrir. Sem segunda foto, manter a primeira. Não ocultar preço nem identificação.
- Filtros e ordenação: tipo, público, marca, tamanho, cor, faixa de preço e disponibilidade. Perfumes: volume e família olfativa. Relógios: material e diâmetro. Ordenar por relevância, novidades e preço.
- Estados: quantos resultados restam; remover cada filtro ou limpar todos; diferenciar ausência de resultados, carregamento e falha de rede; esgotado com aviso de reposição (com autorização).
- Teste: o mesmo produto unissex aparece em duas categorias sem duplicar estoque; ao voltar, a pessoa retorna à mesma linha da grade.

## Produto (página 10)
- Galeria ocupa cerca de dois terços. À direita: título, preço, cor (com nome e amostras), tamanho (linha reta, sem padrão), botão "Adicionar à sacola" (café, com ícone de sacola).
- Galeria com arrasto: peça central grande e variações laterais menores e desfocadas. Sincronizar imagem, cor, nome, preço e estoque. Zoom e tela cheia.
- Adicionar: se faltar escolha, direcionar o foco ao campo. Confirmar variação antes de abrir a sacola lateral. No celular, galeria primeiro e controles logo abaixo.
- Ao rolar: "Detalhes da peça" com composição, caimento e cuidados (sem guia de medidas); avaliações verificadas, fotos moderadas, itens similares, vistos recentemente e combinações.
- Teste: trocar marfim por café e confirmar o estoque; se M não existir na nova cor, desmarcar M e explicar. A sacola recebe exatamente o item mostrado.

## Sacola (página 11)
- Painel lateral (ao adicionar): miniatura, nome, cor, tamanho, preço, quantidade, remover e subtotal. "Revisar sacola" leva à versão ampliada; "Continuar comprando" devolve ao ponto de origem.
- Versão ampliada: produtos à esquerda, resumo à direita (CEP com edição manual, cupom, subtotal, frete e total). No celular, resumo recolhível. "Finalizar compra" só depois da revisão.
- Estado único: alterar quantidades atualiza contador, estoque e total em todas as versões. Sacola local ao entrar na conta, sem linhas duplicadas. Item que mudou de preço ou acabou: destacar a diferença antes de seguir.
- Sacola vazia: recolher o resumo e oferecer "Continuar comprando". Nenhuma cobrança acontece na revisão.
- Teste: camisa R$ 189 e bolsa R$ 249 somam R$ 438 nas duas versões. Com frete R$ 12 e sem desconto, o total é R$ 450.

## Cadastro e e-mail (página 12)
- A conta é obrigatória para fechar o pedido. Permite navegar e montar a sacola antes de entrar. E-mail e senha, ou Google. Sem login Apple. Sem checkout como visitante.
- Criar conta: nome completo, e-mail, senha (mostrar senha, "Já tem conta? Entrar", recuperação). CPF, telefone e endereço entram na compra conforme a necessidade; retornar ao passo correto com a sacola intacta.
- Código de verificação de seis dígitos com validade curta. Permitir colar, corrigir o endereço e reenviar com intervalo. Limitar tentativas e invalidar códigos anteriores após reenvio ou uso.
- E-mails transacionais: marfim ao fundo, Bossa e EST. 2026 no topo, título direto, código em destaque. Orientação para não compartilhar o código. Texto selecionável e versão simples. Padrão para recuperação de senha, pedido recebido, pagamento confirmado, expedição, entrega e devolução.
- Teste: código expirado falha na primeira vez; o segundo, com novo código, valida uma única vez e a pessoa continua a compra sem refazer a seleção.

## Checkout (página 13)
- Três etapas com a ativa evidente: 1 Dados, 2 Entrega, 3 Pagamento. Resumo visível no computador e recolhível no celular. Voltar preserva os campos.
- Dados: conta confirmada; nome, telefone e CPF quando exigido pela operação; validar cada campo junto ao erro.
- Entrega: endereço salvo ou novo, CEP com edição manual, número, complemento, bairro, cidade e UF. Modalidades disponíveis com prazo e valor. Recalcular o total ao mudar o endereço.
- Pagamento: Pix e cartão de crédito via Mercado Pago. Desconto Pix e parcelas conforme regras vigentes. Boleto desabilitado. Exibir itens, descontos, entrega e total antes de "Confirmar pedido".
- Resposta: Pix mostra QR Code, Pix Copia e Cola e validade. Cartão informa resultado ou processamento. Recusa ou expiração: permite tentar de novo sem criar pedido duplicado nem perder os dados de entrega.
- Teste: compra em ambiente de teste; voltar do pagamento para alterar o CEP; o total reflete o novo frete antes de confirmar.

## Operação de pagamento e entrega (página 14)
- Cotação: Melhor Envio para Correios e transportadoras; entrega local no Recife; retirada combinada; frete grátis por região ou faixa de compra. Serviço só aparece se contratado e testado. Cotação indisponível nunca vira frete zero.
- Preço final calculado no servidor, em centavos. Registrar valores unitários, quantidades, cupom, desconto Pix, frete e total. Revalidar estoque antes de abrir uma tentativa.
- Cobrança: identificador único por tentativa; reutilizar ao repetir a mesma requisição. Cartão só pelo componente seguro do provedor. Nunca gravar número completo, código de segurança ou dados brutos.
- Confirmação: validar a assinatura do aviso do Mercado Pago; consultar o pagamento no servidor; confirmar pedido, valor e moeda; processar eventos repetidos uma única vez. A página de retorno não autoriza liberar o envio.
- Estoque: reserva por prazo definido; ao aprovar, consolidar a saída uma única vez; liberar reservas vencidas ou canceladas; confirmação tardia após liberação vai para conciliação antes da expedição.
- Pedido: separar estados de pagamento e entrega. Mostrar número, resumo, previsão e acompanhamento. Após aprovação: separação, registro fotográfico, postagem e entrega. Retirada: registrar disponibilidade e recebimento.
- Exceções: cancelamento, devolução parcial, reembolso e contestação com valor, motivo e histórico. Acompanhar divergências, pagamentos pendentes e falhas de comunicação. Não prometer prazo que a operação ainda não confirmou.
- Teste: repetir a confirmação, reenviar uma notificação e simular dois clientes buscando a última unidade. Resultado esperado: uma venda por unidade e nenhuma baixa ou mensagem duplicada.

## Conta do cliente (página 15)
- Visão geral, pedidos, favoritos, dados e segurança, endereços, cupons, trocas e devoluções, atendimento e sair. Um só cabeçalho, sem repetir ícones. No celular, priorizar o último pedido e o rastreio. Ferramentas de gestão ficam em áreas independentes.
- Pós-compra: situação, prazo, código de rastreio, itens e comprovantes. "Comprar novamente" verifica estoque e preço atuais. Troca parte da peça comprada, com motivo, anexos opcionais e acompanhamento por protocolo.
- Ajuda e mensagens: FAQ, formulário e WhatsApp. Registrar mensagem, responsável, anexos e resposta no histórico. E-mail e WhatsApp transacionais usam canais configurados. Alertas de preço, reposição e sacola abandonada seguem preferências e limites de frequência.
- Privacidade e retorno: atualizar dados, senha e preferências. O cliente só vê seus próprios registros. Encerrar lembretes após a compra ou cancelamento da autorização. Falha de envio: manter a informação disponível na conta.
- Teste: duas contas de teste; isolamento de pedidos, endereços e protocolos. Ao sair, o histórico privado desaparece, inclusive ao voltar no navegador.

## Painel de gestão (páginas 16 a 18), ADMIN 01
- Barra lateral própria. Sem menu de vitrine, sacola ou conta de consumidor.
- Visão geral acionável: período, vendas, pedidos, ticket médio e lucro estimado; gráfico de sete dias; "Para resolver hoje" com filas filtradas (pedidos para enviar, estoque baixo, mensagens sem resposta).
- Pedidos e clientes: busca por número, cliente, produto ou código da variação. Em cada pedido: itens, pagamento, entrega, histórico, comunicação, troca e reembolso. Cada mudança registra operador e horário. Dados restritos por função.
- Rotina sem código: editar catálogo, preços, estoque, promoções, vitrine, looks, links, políticas, modelos de e-mail e avisos pelo painel. Prévia, rascunho, publicação por pessoa autorizada e restauração de versão.
- Dados reais: tabelas com filtros, paginação e estados vazios. Falhas de integração e data de atualização visíveis. Custo ausente: marcar o lucro como incompleto.
- Catálogo: produtos (título, marca, descrição, categoria, públicos, material, cuidados, preço, custo, fotos; por SKU: cor, tamanho ou volume, peso, dimensões, quantidade; duplicar rascunho e arquivar sem quebrar pedidos antigos). Estoque separado em disponível, reservado e vendido por variação; entrada, saída, devolução, motivo e responsável; aviso de estoque mínimo; ajuste em lote com prévia e confirmação.
- Vitrine e looks: ordenar destaques; editar textos e imagens por tela; no editor do look, tocar na foto cria um número, vincula o produto, posiciona no corpo e confirma a versão móvel; sinalizar vínculos inativos ou sobrepostos antes de publicar.
- Promoções: período, limite por pessoa, compra mínima, categorias, regra de acúmulo, desconto Pix ou parcelamento. Simular total e margem antes de ativar. Não inventar descontos nem disponibilidade.
- Preço e margem: sugerir preço a partir de custo, despesas unitárias, taxas e margem-alvo por categoria. Preço = custo ÷ (1 − taxas − margem). Bloquear denominador inválido e alertar quando faltar dado.
- Financeiro: conciliar pedidos com repasses, taxas e estornos; custos fixos e variáveis, entradas, saídas e reservas; relatórios por período, exportação e conferência de divergências; regra de cálculo do lucro estimado visível.
- Qualidade: títulos, descrições, fotos, textos alternativos, links, endereços canônicos, mapa do site e dados de produto. llms.txt apenas com conteúdo público. Alertas de erro, integração desconectada e pedido parado.
- Teste: editar uma cor, mover um marcador e agendar campanha em prévia; confirmar mudanças no catálogo e no celular; restaurar a versão e verificar o histórico.
- Registro de expedição (página 18): 01 abrir conferência (pedido pago e volume; lista de itens, quantidades, cores e tamanhos; operador identificado; pacotes independentes); 02 fotografar produtos (estado visível de cada peça; ampliar; repetir a captura); 03 caixa aberta (foto superior com todos os produtos; foto com a proteção quando necessário; sem expor endereço, telefone ou documentos); 04 caixa fechada (lacre e integridade; código de rastreio separado; se a imagem falhar, manter rascunho e indicar a etapa pendente); 05 liberar expedição (servidor valida fotos obrigatórias e lista de itens; "Marcar como enviado" bloqueado até o registro estar completo; guardar pedido, volume, operador, data, hora e histórico; confirmar postagem real antes de avisar o cliente); 06 consulta com acesso restrito (originais em área privada, histórico de novas versões e registro de acessos; relatório por pedido para análise autorizada; retenção e descarte definidos com o responsável).
- Teste: interromper a conexão depois da foto da caixa aberta; reabrir o pedido e retomar do ponto salvo; tentar finalizar sem o lacre e confirmar o bloqueio nos dois lados, interface e servidor.

## Estúdio de conteúdo (páginas 19 e 20), ADMIN 02
- Barra lateral própria: Visão geral, Criar conteúdo, Biblioteca, Calendário, Aprovações, Modelos, Configurações (e Campanhas).
- Criação automática: produto, coleção ou campanha como origem. Importar fotos autorizadas, preço vigente, disponibilidade e link. Avisar sobre mídia ausente, baixa resolução ou produto inativo.
- Gerar materiais: imagens editoriais, vídeos verticais para Instagram e TikTok, capas, legendas e versões para Google Ads e Meta Ads. Preservar cor, proporção, tecido e detalhes reais. Não inventar atributos, marcas, depoimentos ou ofertas.
- Acompanhar: fila, progresso, falhas e custo previsto quando aplicável. Ao concluir, avisar "Pronto para revisão". Permitir refazer somente uma versão. Salvar na biblioteca com produto, canal, data e versão.
- Revisar: abrir cada peça no editor; comparar versões; aprovar, corrigir ou rejeitar. Se uma integração estiver desconectada, oferecer exportar o rascunho e indicar o que falta para ativar o canal.
- Editor e assistente: canal e formato; ajustar cortes, duração, capa, imagens, ordem das cenas, texto e legenda. Comandos como "encurte para 10 segundos" criam nova versão reversível.
- Calendário: aprovar, programar, reagendar, pausar e cancelar. Fuso, canal e conta de destino à vista. Só marcar como concluída após confirmação do canal. Falha: motivo e nova tentativa sem duplicação.
- Google Ads e Meta Ads: objetivo, criativos, textos, página de destino, público, período e sugestão de orçamento. Exige confirmação do responsável para conta, valor e limite antes de ativar. Alterar a verba exige nova autorização.
- Relatórios: campanhas com investimento, alcance, cliques, conversões e vendas atribuídas quando houver dados. Indicar fonte e período. Deixar claro quando não existir medição. Guardar histórico de edições, aprovações e pausas.
- Teste: um editor cria e exporta, mas não autoriza gasto. Desconectar um canal durante o teste: a tarefa fica pendente ou falha com explicação, sem falso sucesso.
- Regra de ouro: nenhuma versão sai do rascunho nem gera gasto publicitário por conta própria.

## Bento (página 21)
- Mascote: bolinha em tom linho (`#E5D4BA` como ponto de partida), com dois traços café de pontas redondas. Sem boca, sobrancelhas, braços ou pernas. Sombra discreta; forma plana.
- Cinco expressões: Neutro (olhos verticais que piscam em intervalos irregulares), Feliz (dois arcos e a esfera sobe um pouco antes de voltar), Triste (olhos inclinados para cima no centro), Irritado (traços para dentro, pulso breve; reservado a situações lúdicas, nunca dirigido ao cliente), Entusiasmado (olhos em ângulos e dois saltos pequenos).
- Conversa: português brasileiro direto, gentil e leve. Ajuda com produtos, combinações, entrega, pedidos e trocas. Consulta a loja antes de afirmar preço, prazo ou estoque. Assinatura: apenas "Bento".
- Limites: pedidos pessoais exigem autenticação. Nunca pede senha, código ou cartão. Se a resposta depender da equipe, oferece encaminhamento com protocolo. O atalho é discreto e não cobre a compra. Permite reduzir movimento e fechar o chat.
- Teste: as cinco animações; cada estado em prévia. Com redução de movimento, a expressão final fica estática e o atendimento continua utilizável.

## Dados e permissões (página 22)
- Ambientes separados: desenvolvimento, prévia e produção, com projetos e dados não relacionados.
- Acesso: área interna com HTTPS, autenticação em dois fatores, sessões revogáveis e permissões no servidor. Separar gestão, expedição, atendimento, edição de conteúdo e aprovação de campanhas. O público nunca recebe credenciais de serviço.
- Catálogo: produto, variações, movimentos de estoque. Cada variação tem SKU único. Look com marcadores e produtos. Guardar ordem, enquadramento e coordenadas relativas por tela. Cadastro e mídia têm rascunho, versão publicada e histórico.
- Venda: sacola e itens por variação; pedido com preço preservado. Identificadores próprios para cobrança, reembolso, volume, foto e rastreio. Notificações vinculadas à origem. Mudanças sensíveis sem segredos nem conteúdo de cartão.
- Conteúdo: campanha, versões de criativo, aprovação, agendamento e resultado. Mídia e produto relacionados. Processamento em tarefas com fila, limite de tentativas e prevenção de duplicidade.
- Dados privados: se usar Supabase, políticas de acesso por linha nas tabelas expostas; anexos com limite de tamanho; links temporários apenas para pessoas autorizadas; teste de restauração de backup em ambiente separado.
- Operação: credenciais de teste separadas das reais. Erros e alertas de pagamento, acesso, expedição e publicação. Retenção e tratamento de dados de comunicação definidos com o responsável antes do lançamento.
- Teste: um cliente não acessa painéis. Quem edita conteúdo não vê endereços nem fotos de expedição. Quem embala o pedido não altera orçamento. Essas restrições valem também no servidor.

## Roteiro de testes (página 23)
- T01 Visual: 320, 390, 768, 1440 e 1920 px. Safari no iPhone e navegadores de computador. Logo, EST. 2026, margens, ícones e rodapé sem cortes.
- T02 Movimento: rolar para frente e para trás; ver os quatro produtos sem setas nem miniaturas; gesto horizontal sem bloquear o vertical; repetir com movimento reduzido.
- T03 Look: tocar nos números do corpo e da bolsa com recortes diferentes; escolher uma só peça; adicionar e retirar outra; trocar tamanho; verificar subtotal e sacola.
- T04 Produto: cor esgotada, nome comprido, imagem ausente, pesquisa com erro, filtro sem resultados; volta ao catálogo e detalhes abaixo da primeira tela.
- T05 Conta: cadastro por e-mail, repetir código, Google, recuperar senha, retomar checkout; verificar favoritos, protocolos, rastreio e privacidade entre usuários.
- T06 Compra: ambas as sacolas, CEP inválido, cupom expirado, frete indisponível, Pix vencido, cartão recusado, clique duplo, confirmação repetida, reembolso.
- T07 Operação: concorrer pela última unidade; conferir indicadores; editar vitrine e restaurar; tentar despachar sem a caixa aberta; repetir envio de foto e revisar o histórico.
- T08 Estúdio: gerar, revisar e exportar; material incompleto; canal desconectado; aprovação negada; agendamento cancelado. Não usar verba real nos testes.
- T09 Bento: ver cinco expressões, navegar por teclado, chamar a equipe, testar pergunta sem resposta; validar limites sobre dados pessoais e atalho fora dos botões de compra.
- T10 Qualidade: foco, contraste, zoom, textos alternativos, carregamento em rede lenta, imagens responsivas, links, página 404 e ausência de erros inesperados no console.
- Evidências esperadas: capturas de celular e computador e gravação curta da abertura, do look e da compra. Apontar a versão testada, as limitações e como reproduzi-las.

## Ordem de implementação e entrega (página 24)
- 01 Base: inspecionar o repositório, configurar a prévia e criar regras de cores, fontes, espaçamento, ícones, botões e acessibilidade.
- 02 Vitrine: home, menu B, busca, look numerado, catálogo, página da peça e sacola em duas versões.
- 03 Compra: conta, e-mails, estoque, entrega, pagamento de teste e pós-venda. Sucesso, espera, recusa, repetição e cancelamento.
- 04 Operação: gestão, registro fotográfico, estúdio, aprovação de campanhas e Bento. Executar os testes da página 23 e corrigir os bloqueios.
- Só declarar uma integração pronta quando houver teste no ambiente correspondente.
- Confirmar antes de publicar: endereço e DNS do domínio, contas dos serviços, licença da fonte, fotos autorizadas, contatos, políticas, preços, estoque, frete, regras de desconto e limites de mídia. Domínio informado: abossastore.com.br (configuração de DNS ainda não verificada).
- Limite de publicação: a primeira entrega é uma prévia para revisão. Publicar, alterar DNS, enviar campanhas reais ou assumir custos depende de autorização expressa do responsável.
