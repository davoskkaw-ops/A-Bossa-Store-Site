-- Teste de isolamento de acesso (RLS) para o esquema da Bossa.
-- Rodar só em banco local ou descartável, depois de supabase/migrations/0001_init.sql e 0002_conta_gestao.sql.
-- Não contém dados reais. Usa uma transação que termina em ROLLBACK. Falha com erro se alguma regra estiver errada.
-- Pré-requisito: auth.users e auth.uid() existem (no Supabase já existem; localmente, use stubs).

begin;

create or replace function pg_temp.contar_como(uid uuid, consulta text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
  execute consulta into n;
  reset role;
  return n;
end $$;

-- Verdadeiro quando o comando não alterou nenhuma linha ou foi recusado pelo banco.
create or replace function pg_temp.bloqueado_como(uid uuid, comando text) returns boolean
language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
  begin
    execute comando;
    get diagnostics n = row_count;
    reset role;
    return n = 0;
  exception when others then
    reset role;
    return true;
  end;
end $$;

create or replace function pg_temp.esperar(rotulo text, obtido bigint, esperado bigint) returns void
language plpgsql as $$
begin
  if obtido is distinct from esperado then
    raise exception 'FALHOU: % (obtido %, esperado %)', rotulo, obtido, esperado;
  end if;
  raise notice 'ok: % = %', rotulo, obtido;
end $$;

create or replace function pg_temp.esperar_bloqueio(rotulo text, bloqueado boolean) returns void
language plpgsql as $$
begin
  if not bloqueado then
    raise exception 'FALHOU: % deveria ser bloqueado', rotulo;
  end if;
  raise notice 'ok: bloqueado - %', rotulo;
end $$;

-- Leitura como visitante anônimo (role anon, sem sessão).
create or replace function pg_temp.contar_anonimo(consulta text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  execute consulta into n;
  reset role;
  return n;
end $$;

-- Verdadeiro quando o visitante anônimo não tem acesso à tabela (permissão negada).
create or replace function pg_temp.sem_acesso_anonimo(consulta text) returns boolean
language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  begin
    execute consulta into n;
    reset role;
    return false;
  exception when others then
    reset role;
    return true;
  end;
end $$;

-- Verdadeiro quando o banco recusa o comando (restrição de tabela, trigger ou função), como o dono do teste.
create or replace function pg_temp.recusado(comando text) returns boolean
language plpgsql as $$
begin
  execute comando;
  return false;
exception when others then
  return true;
end $$;

-- Identidades de teste (UUIDs fixos, sem dados reais).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'cliente-a@teste.local'),
  ('00000000-0000-0000-0000-000000000002', 'cliente-b@teste.local'),
  ('00000000-0000-0000-0000-000000000003', 'gestao@teste.local'),
  ('00000000-0000-0000-0000-000000000004', 'expedicao@teste.local'),
  ('00000000-0000-0000-0000-000000000005', 'estudio@teste.local');

insert into public.perfis (id, nome, papeis) values
  ('00000000-0000-0000-0000-000000000001', 'Cliente A', array['cliente']::public.app_role[]),
  ('00000000-0000-0000-0000-000000000002', 'Cliente B', array['cliente']::public.app_role[]),
  ('00000000-0000-0000-0000-000000000003', 'Gestão', array['gestao']::public.app_role[]),
  ('00000000-0000-0000-0000-000000000004', 'Expedição', array['expedicao']::public.app_role[]),
  ('00000000-0000-0000-0000-000000000005', 'Estúdio', array['estudio']::public.app_role[]);

-- Ids de texto, como no app. Produto publicado só é gravado com sessão da gestão (trigger produtos_so_gestao_publica).
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true); end $$;
insert into public.produtos (id, slug, nome, categoria, departamento, status, preco_centavos, custo_centavos) values
  ('p-camisa-publicada', 'camisa-publicada', 'Camisa publicada', 'camisas', 'masculino', 'publicado', 18900, 7200),
  ('p-bolsa-rascunho', 'bolsa-rascunho', 'Bolsa em rascunho', 'bolsas', 'feminino', 'rascunho', 24900, null);
do $$ begin perform set_config('request.jwt.claim.sub', '', true); end $$;

insert into public.variantes (sku, produto_id, cor, tamanho, estoque) values
  ('CAM-PUB-M', 'p-camisa-publicada', 'Marfim', 'M', 5),
  ('BOL-RAS-U', 'p-bolsa-rascunho', 'Couro', 'Único', 2);

insert into public.enderecos (cliente_id, rotulo, cep, logradouro, numero, bairro, cidade, uf) values
  ('00000000-0000-0000-0000-000000000001', 'Casa', '50050000', 'Rua Teste', '1', 'Centro', 'Recife', 'PE');

insert into public.pedidos (id, cliente_id, subtotal_centavos, total_centavos, endereco, forma_pagamento, chave_idempotencia) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', 18900, 18900, '{"cidade":"Recife"}', 'pix', 'teste-pedido-a'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000002', 18900, 18900, '{"cidade":"Recife"}', 'pix', 'teste-pedido-b');

insert into public.itens_pedido (pedido_id, sku, nome_produto, opcoes, preco_unitario_centavos, quantidade) values
  ('20000000-0000-0000-0000-00000000000a', 'CAM-PUB-M', 'Camisa publicada', 'Marfim · M', 18900, 1),
  ('20000000-0000-0000-0000-00000000000b', 'CAM-PUB-M', 'Camisa publicada', 'Marfim · M', 18900, 1);

insert into public.registros_expedicao (pedido_id) values ('20000000-0000-0000-0000-00000000000a');
insert into public.tarefas_conteudo (produto_id) values ('p-camisa-publicada');
insert into public.campanhas (nome, canal, produto_id, orcamento_diario_centavos, status)
  values ('Campanha de teste', 'meta_ads', 'p-camisa-publicada', 0, 'rascunho');

-- Fixtures das tabelas da 0001 (vitrine, looks, sessões) e da 0002 (catálogo, operação, atendimento, financeiro).
insert into public.produto_custos (produto_id, custo_centavos) values ('p-camisa-publicada', 7200);
insert into public.looks (id, titulo, texto_alternativo, arte, publicado, versao_movel_conferida, ordem) values
  ('look-linho', 'Linho ao sol', 'Modelo de camisa de linho marfim', 'camisa', true, true, 1),
  ('look-rascunho', 'Look em rascunho', 'Look ainda não publicado', 'blazer', false, false, 2);
insert into public.look_marcadores (look_id, numero, produto_id, x, y, celular_x, celular_y) values
  ('look-linho', 1, 'p-camisa-publicada', 0.4200, 0.3000, 0.4600, 0.3300),
  ('look-linho', 2, 'p-camisa-publicada', 0.5600, 0.6800, null, null),
  ('look-rascunho', 1, 'p-camisa-publicada', 0.5000, 0.5000, null, null);
insert into public.vitrine_momentos (id, produto_id, ordem, texto_alternativo, publicado) values
  ('hero-1', 'p-camisa-publicada', 1, 'Camisa de linho em destaque', true),
  ('hero-2', 'p-bolsa-rascunho', 2, 'Bolsa em rascunho', false);
insert into public.sessoes (id, usuario_id) values
  ('sess-a', '00000000-0000-0000-0000-000000000001'),
  ('sess-b', '00000000-0000-0000-0000-000000000002');
insert into public.cupons (codigo, percentual, validade, ativo) values
  ('BEMVINDO', 10, now() + interval '30 days', true),
  ('ANTIGO', 5, now() - interval '1 day', false);
insert into public.configuracoes (id, dados) values (true, '{"loja": "teste"}');
insert into public.movimentos_estoque (sku, delta, tipo, motivo, ator) values ('CAM-PUB-M', 1, 'entrada', 'Teste', 'gestao');
insert into public.volumes (pedido_id, ordem) values ('20000000-0000-0000-0000-00000000000a', 1);
insert into public.acessos_expedicao (pedido_id, operador) values ('20000000-0000-0000-0000-00000000000a', 'expedicao');
insert into public.mensagens_atendimento (cliente_id, tema, texto) values
  ('00000000-0000-0000-0000-000000000001', 'pedido', 'Mensagem de teste do cliente A');
insert into public.trocas (protocolo, cliente_id, pedido_id, sku, quantidade, motivo) values
  ('TRC-0001', '00000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'CAM-PUB-M', 1, 'Tamanho');
insert into public.lancamentos_financeiros (tipo, descricao, valor_centavos, data, ator) values
  ('custo_fixo', 'Aluguel de teste', 100000, date '2026-12-01', 'gestao');
insert into public.preferencias (cliente_id) values ('00000000-0000-0000-0000-000000000001');
insert into public.notificacoes (destinatario_id, origem_tipo, origem_id, canal) values
  ('00000000-0000-0000-0000-000000000001', 'pedido', '20000000-0000-0000-0000-00000000000a', 'email');
insert into public.anexos (dono_tipo, dono_id, nome, bytes) values ('mensagem', 'teste', 'foto.jpg', 1000);
insert into public.eventos_pagamento (id_evento, pedido_id, conteudo) values
  ('evt-1', '20000000-0000-0000-0000-00000000000a', '{"id": "evt-1", "status": "aprovado", "valor": 18900, "moeda": "BRL"}');

-- Cliente: vê só os próprios dados.
select pg_temp.esperar('cliente A vê só o próprio pedido', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.pedidos'), 1);
select pg_temp.esperar('cliente A vê só o próprio perfil', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.perfis'), 1);
select pg_temp.esperar('cliente A vê só os próprios endereços', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.enderecos'), 1);
select pg_temp.esperar('cliente B não vê endereço de A', pg_temp.contar_como('00000000-0000-0000-0000-000000000002', 'select count(*) from public.enderecos'), 0);
select pg_temp.esperar('cliente B não vê itens do pedido de A', pg_temp.contar_como('00000000-0000-0000-0000-000000000002', 'select count(*) from public.itens_pedido where pedido_id = ''20000000-0000-0000-0000-00000000000a'''), 0);
select pg_temp.esperar('cliente não vê expedição', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.registros_expedicao'), 0);
select pg_temp.esperar('cliente não vê conteúdo nem campanhas', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select (select count(*) from public.tarefas_conteudo) + (select count(*) from public.campanhas)'), 0);
select pg_temp.esperar('cliente não vê auditoria', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.auditoria'), 0);

-- Vitrine: visitante e cliente veem só produtos publicados e as variantes deles.
select pg_temp.esperar('cliente vê só produto publicado', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.produtos'), 1);
select pg_temp.esperar('cliente não vê estoque de variante de rascunho', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.variantes'), 1);
-- Custo do produto (produtos.custo_centavos) não é legível por autenticado, nem pela gestão: o custo fica em produto_custos.
select pg_temp.esperar_bloqueio('cliente não lê custo em produtos', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'select custo_centavos from public.produtos'));
select pg_temp.esperar_bloqueio('gestão não lê custo em produtos (custo fica em produto_custos)', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000003', 'select custo_centavos from public.produtos'));

-- Cliente não altera pedido, papel nem perfis de terceiros.
select pg_temp.esperar_bloqueio('cliente não marca pedido como pago', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'update public.pedidos set status_pagamento = ''aprovado'''));
select pg_temp.esperar_bloqueio('cliente não se promove a gestão', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'update public.perfis set papeis = array[''gestao'']::public.app_role[] where id = ''00000000-0000-0000-0000-000000000001'''));
select pg_temp.esperar_bloqueio('cliente não cria perfil', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'insert into public.perfis (id, nome) values (gen_random_uuid(), ''Intruso'')'));

-- Gestão: vê tudo.
select pg_temp.esperar('gestão vê todos os pedidos', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.pedidos'), 2);
select pg_temp.esperar('gestão vê todos os produtos', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.produtos'), 2);
select pg_temp.esperar('gestão vê todas as variantes', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.variantes'), 2);

-- Expedição: vê pedidos e expedição; não vê conteúdo nem campanhas; não vê rascunhos de produto.
select pg_temp.esperar('expedição vê todos os pedidos', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.pedidos'), 2);
select pg_temp.esperar('expedição vê registros de expedição', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.registros_expedicao'), 1);
select pg_temp.esperar('expedição não vê campanhas', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.campanhas'), 0);
select pg_temp.esperar('expedição não vê produto em rascunho', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.produtos'), 1);
select pg_temp.esperar_bloqueio('expedição não altera preço do pedido', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000004', 'update public.pedidos set total_centavos = 1'));
select pg_temp.esperar_bloqueio('expedição não libera envio sem fotos', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000004', 'update public.registros_expedicao set liberado = true'));

-- Estúdio: não vê pedidos, endereços nem expedição; cria e edita só rascunhos sem verba.
select pg_temp.esperar('estúdio não vê pedidos', pg_temp.contar_como('00000000-0000-0000-0000-000000000005', 'select count(*) from public.pedidos'), 0);
select pg_temp.esperar('estúdio não vê endereços', pg_temp.contar_como('00000000-0000-0000-0000-000000000005', 'select count(*) from public.enderecos'), 0);
select pg_temp.esperar('estúdio não vê expedição', pg_temp.contar_como('00000000-0000-0000-0000-000000000005', 'select count(*) from public.registros_expedicao'), 0);
select pg_temp.esperar('estúdio vê a campanha em rascunho', pg_temp.contar_como('00000000-0000-0000-0000-000000000005', 'select count(*) from public.campanhas'), 1);
select pg_temp.esperar_bloqueio('estúdio não ativa campanha', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000005', 'update public.campanhas set status = ''ativa'''));
select pg_temp.esperar_bloqueio('estúdio não define verba', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000005', 'update public.campanhas set orcamento_diario_centavos = 50000'));
select pg_temp.esperar_bloqueio('estúdio não autoriza gasto', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000005', 'update public.campanhas set autorizacao = ''{"por":"estudio"}''::jsonb'));
select pg_temp.esperar_bloqueio('estúdio não cria campanha já ativa', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000005', 'insert into public.campanhas (nome, canal, status) values (''X'', ''meta_ads'', ''ativa'')'));
select pg_temp.esperar_bloqueio('estúdio não mexe em pedidos', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000005', 'update public.pedidos set status_expedicao = ''enviado'''));

-- Visitante anônimo: só a vitrine publicada. Sem grant, não lê pedidos, perfis, cupons, sessões, custos ou atendimento.
select pg_temp.esperar('anônimo vê só produto publicado', pg_temp.contar_anonimo('select count(*) from public.produtos'), 1);
select pg_temp.esperar('anônimo lê nome e preço do produto publicado', pg_temp.contar_anonimo('select count(*) from public.produtos where nome = ''Camisa publicada'' and preco_centavos = 18900'), 1);
select pg_temp.esperar_bloqueio('anônimo não lê custo do produto publicado', pg_temp.sem_acesso_anonimo('select custo_centavos from public.produtos'));
select pg_temp.esperar('anônimo vê só variante de produto publicado', pg_temp.contar_anonimo('select count(*) from public.variantes'), 1);
select pg_temp.esperar('anônimo vê só look publicado', pg_temp.contar_anonimo('select count(*) from public.looks'), 1);
select pg_temp.esperar('anônimo vê marcador só de look publicado', pg_temp.contar_anonimo('select count(*) from public.look_marcadores'), 2);
select pg_temp.esperar('anônimo vê só momento publicado da vitrine', pg_temp.contar_anonimo('select count(*) from public.vitrine_momentos'), 1);
select pg_temp.esperar_bloqueio('anônimo não lê pedidos', pg_temp.sem_acesso_anonimo('select count(*) from public.pedidos'));
select pg_temp.esperar_bloqueio('anônimo não lê perfis', pg_temp.sem_acesso_anonimo('select count(*) from public.perfis'));
select pg_temp.esperar_bloqueio('anônimo não lê cupons', pg_temp.sem_acesso_anonimo('select count(*) from public.cupons'));
select pg_temp.esperar_bloqueio('anônimo não lê sessões', pg_temp.sem_acesso_anonimo('select count(*) from public.sessoes'));
select pg_temp.esperar_bloqueio('anônimo não lê custos', pg_temp.sem_acesso_anonimo('select count(*) from public.produto_custos'));
select pg_temp.esperar_bloqueio('anônimo não lê movimentos de estoque', pg_temp.sem_acesso_anonimo('select count(*) from public.movimentos_estoque'));
select pg_temp.esperar_bloqueio('anônimo não lê mensagens de atendimento', pg_temp.sem_acesso_anonimo('select count(*) from public.mensagens_atendimento'));

-- Vitrine, looks e sessões (políticas da 0001).
select pg_temp.esperar('cliente vê só look publicado', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.looks'), 1);
select pg_temp.esperar('gestão vê todos os looks', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.looks'), 2);
select pg_temp.esperar('cliente vê marcador só de look publicado', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.look_marcadores'), 2);
select pg_temp.esperar('gestão vê todos os marcadores', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.look_marcadores'), 3);
select pg_temp.esperar('cliente vê só momento publicado da vitrine', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.vitrine_momentos'), 1);
select pg_temp.esperar('gestão vê todos os momentos da vitrine', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.vitrine_momentos'), 2);
select pg_temp.esperar('cliente vê só a própria sessão', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.sessoes'), 1);
select pg_temp.esperar('cliente não vê sessão alheia', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.sessoes where id = ''sess-b'''), 0);
select pg_temp.esperar_bloqueio('cliente não cria look', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'insert into public.looks (id, titulo, texto_alternativo, arte) values (''look-novo'', ''Novo'', ''Texto'', ''camisa'')'));
select pg_temp.esperar_bloqueio('cliente não revoga sessão alheia', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'update public.sessoes set revogada_em = now() where id = ''sess-b'''));
select pg_temp.esperar_bloqueio('estúdio não altera a vitrine', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000005', 'update public.vitrine_momentos set publicado = true'));

-- Catálogo, cupons, operação, atendimento e financeiro (políticas da 0002).
select pg_temp.esperar('cliente não vê custo de produto', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.produto_custos'), 0);
select pg_temp.esperar('gestão vê custo de produto', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.produto_custos'), 1);
select pg_temp.esperar('cliente não vê movimento de estoque', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.movimentos_estoque'), 0);
select pg_temp.esperar('gestão vê movimento de estoque', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.movimentos_estoque'), 1);
select pg_temp.esperar('cliente vê só cupom ativo', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.cupons'), 1);
select pg_temp.esperar('gestão vê todos os cupons', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.cupons'), 2);
select pg_temp.esperar_bloqueio('cliente não cria cupom', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'insert into public.cupons (codigo, percentual, validade, ativo) values (''FALSO'', 100, now(), true)'));
select pg_temp.esperar('estúdio não vê configurações', pg_temp.contar_como('00000000-0000-0000-0000-000000000005', 'select count(*) from public.configuracoes'), 0);
select pg_temp.esperar('gestão vê configurações', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.configuracoes'), 1);
select pg_temp.esperar('expedição vê volumes', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.volumes'), 1);
select pg_temp.esperar('cliente não vê volumes', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.volumes'), 0);
select pg_temp.esperar('expedição não vê acessos de expedição', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.acessos_expedicao'), 0);
select pg_temp.esperar('gestão vê acessos de expedição', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.acessos_expedicao'), 1);
select pg_temp.esperar('cliente A vê a própria mensagem', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.mensagens_atendimento'), 1);
select pg_temp.esperar('cliente B não vê mensagem de A', pg_temp.contar_como('00000000-0000-0000-0000-000000000002', 'select count(*) from public.mensagens_atendimento'), 0);
select pg_temp.esperar('gestão vê mensagens de atendimento', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.mensagens_atendimento'), 1);
select pg_temp.esperar_bloqueio('cliente B não envia mensagem em nome de A', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000002', 'insert into public.mensagens_atendimento (cliente_id, tema, texto) values (''00000000-0000-0000-0000-000000000001'', ''pedido'', ''Mensagem forjada'')'));
select pg_temp.esperar('cliente A vê a própria troca', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.trocas'), 1);
select pg_temp.esperar('cliente B não vê troca de A', pg_temp.contar_como('00000000-0000-0000-0000-000000000002', 'select count(*) from public.trocas'), 0);
select pg_temp.esperar_bloqueio('cliente não altera status da troca', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'update public.trocas set status = ''aprovada'''));
select pg_temp.esperar('cliente não vê lançamentos financeiros', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.lancamentos_financeiros'), 0);
select pg_temp.esperar('expedição não vê lançamentos financeiros', pg_temp.contar_como('00000000-0000-0000-0000-000000000004', 'select count(*) from public.lancamentos_financeiros'), 0);
select pg_temp.esperar('gestão vê lançamentos financeiros', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.lancamentos_financeiros'), 1);
select pg_temp.esperar('cliente A vê só as próprias preferências', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.preferencias'), 1);
select pg_temp.esperar('cliente B não vê preferências de A', pg_temp.contar_como('00000000-0000-0000-0000-000000000002', 'select count(*) from public.preferencias'), 0);
select pg_temp.esperar_bloqueio('cliente B não altera preferências de A', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000002', 'update public.preferencias set dados = ''{}''::jsonb'));
select pg_temp.esperar('cliente A vê a própria notificação', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.notificacoes'), 1);
select pg_temp.esperar('cliente B não vê notificação de A', pg_temp.contar_como('00000000-0000-0000-0000-000000000002', 'select count(*) from public.notificacoes'), 0);
select pg_temp.esperar('gestão vê notificações', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.notificacoes'), 1);
select pg_temp.esperar('cliente não vê anexos', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.anexos'), 0);
select pg_temp.esperar('gestão vê anexos', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.anexos'), 1);
select pg_temp.esperar('cliente não vê eventos de pagamento', pg_temp.contar_como('00000000-0000-0000-0000-000000000001', 'select count(*) from public.eventos_pagamento'), 0);
select pg_temp.esperar('gestão vê eventos de pagamento', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'select count(*) from public.eventos_pagamento'), 1);
select pg_temp.esperar_bloqueio('evento de pagamento com dado de cartão é recusado', pg_temp.recusado('insert into public.eventos_pagamento (id_evento, conteudo) values (''evt-2'', ''{"cartao": "4111"}'')'));
select pg_temp.esperar_bloqueio('cliente não reserva estoque por função', pg_temp.bloqueado_como('00000000-0000-0000-0000-000000000001', 'select public.reservar_estoque(''[{"sku": "CAM-PUB-M", "qty": 1}]''::jsonb)'));

-- Esquema: ids do catálogo são texto, ids gerados pelo banco são uuid, e toda tabela public tem RLS ligado.
select pg_temp.esperar('ids do catálogo são texto', (
  select count(*) from information_schema.columns
  where table_schema = 'public' and data_type = 'text' and (table_name, column_name) in (
    ('produtos', 'id'), ('variantes', 'produto_id'), ('tarefas_conteudo', 'produto_id'), ('campanhas', 'produto_id'),
    ('produto_custos', 'produto_id'), ('looks', 'id'), ('look_marcadores', 'look_id'), ('look_marcadores', 'produto_id'),
    ('vitrine_momentos', 'id'), ('vitrine_momentos', 'produto_id'), ('sessoes', 'id'))
), 11);
select pg_temp.esperar('ids gerados pelo banco são uuid', (
  select count(*) from information_schema.columns
  where table_schema = 'public' and column_name = 'id' and data_type = 'uuid' and table_name in (
    'pedidos', 'enderecos', 'itens_pedido', 'registros_expedicao', 'volumes', 'trocas', 'mensagens_atendimento',
    'lancamentos_financeiros', 'notificacoes', 'anexos', 'movimentos_estoque', 'tarefas_conteudo', 'campanhas')
), 13);
select pg_temp.esperar('toda tabela public tem RLS ligado', (
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 0);

-- Privilégios de coluna em produtos: anônimo e autenticado não têm select de tabela (que cobriria custo_centavos),
-- não leem o custo, e leem as 12 colunas públicas.
select pg_temp.esperar('anônimo e autenticado sem select de tabela em produtos', (
  select count(*) from (values ('anon'), ('authenticated')) r(papel)
  where has_table_privilege(r.papel, 'public.produtos', 'select')
), 0);
select pg_temp.esperar('anônimo e autenticado sem select em produtos.custo_centavos', (
  select count(*) from (values ('anon'), ('authenticated')) r(papel)
  where has_column_privilege(r.papel, 'public.produtos', 'custo_centavos', 'select')
), 0);
select pg_temp.esperar('anônimo e autenticado leem as colunas públicas de produtos', (
  select count(*) from (values ('anon'), ('authenticated')) r(papel),
    (values ('id'), ('slug'), ('nome'), ('marca'), ('descricao'), ('categoria'), ('departamento'), ('unissex'),
            ('novidade'), ('status'), ('preco_centavos'), ('atualizado_em')) c(coluna)
  where has_column_privilege(r.papel, 'public.produtos', c.coluna, 'select')
), 24);

-- Gestão ativa campanha quando a regra permite.
select pg_temp.esperar('gestão pode ativar campanha', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'with u as (update public.campanhas set status = ''ativa'' returning 1) select count(*) from u'), 1);

rollback;
