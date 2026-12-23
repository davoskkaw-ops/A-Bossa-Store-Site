-- Teste de isolamento de acesso (RLS) para o esquema da Bossa.
-- Rodar só em banco local ou descartável, depois de supabase/migrations/0001_init.sql.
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

insert into public.produtos (id, slug, nome, categoria, departamento, status, preco_centavos) values
  ('10000000-0000-0000-0000-000000000001', 'camisa-publicada', 'Camisa publicada', 'camisas', 'masculino', 'publicado', 18900),
  ('10000000-0000-0000-0000-000000000002', 'bolsa-rascunho', 'Bolsa em rascunho', 'bolsas', 'feminino', 'rascunho', 24900);

insert into public.variantes (sku, produto_id, cor, tamanho, estoque) values
  ('CAM-PUB-M', '10000000-0000-0000-0000-000000000001', 'Marfim', 'M', 5),
  ('BOL-RAS-U', '10000000-0000-0000-0000-000000000002', 'Couro', 'Único', 2);

insert into public.enderecos (cliente_id, rotulo, cep, logradouro, numero, bairro, cidade, uf) values
  ('00000000-0000-0000-0000-000000000001', 'Casa', '50050000', 'Rua Teste', '1', 'Centro', 'Recife', 'PE');

insert into public.pedidos (id, cliente_id, subtotal_centavos, total_centavos, endereco, forma_pagamento, chave_idempotencia) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', 18900, 18900, '{"cidade":"Recife"}', 'pix', 'teste-pedido-a'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000002', 18900, 18900, '{"cidade":"Recife"}', 'pix', 'teste-pedido-b');

insert into public.itens_pedido (pedido_id, sku, nome_produto, opcoes, preco_unitario_centavos, quantidade) values
  ('20000000-0000-0000-0000-00000000000a', 'CAM-PUB-M', 'Camisa publicada', 'Marfim · M', 18900, 1),
  ('20000000-0000-0000-0000-00000000000b', 'CAM-PUB-M', 'Camisa publicada', 'Marfim · M', 18900, 1);

insert into public.registros_expedicao (pedido_id) values ('20000000-0000-0000-0000-00000000000a');
insert into public.tarefas_conteudo (produto_id) values ('10000000-0000-0000-0000-000000000001');
insert into public.campanhas (nome, canal, produto_id, orcamento_diario_centavos, status)
  values ('Campanha de teste', 'meta_ads', '10000000-0000-0000-0000-000000000001', 0, 'rascunho');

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

-- Gestão ativa campanha quando a regra permite.
select pg_temp.esperar('gestão pode ativar campanha', pg_temp.contar_como('00000000-0000-0000-0000-000000000003', 'with u as (update public.campanhas set status = ''ativa'' returning 1) select count(*) from u'), 1);

rollback;
