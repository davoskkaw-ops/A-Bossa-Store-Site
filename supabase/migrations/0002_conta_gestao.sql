-- Bossa · complemento ao esquema inicial (conta do cliente e painel de gestão).
-- STATUS: NÃO APLICADO. Depende de 0001_init.sql. Testado só em Postgres 16 local, com stubs de auth
-- (supabase/tests/rls_isolamento.sql). Cada tabela é definida uma única vez na cadeia 0001 -> 0002.
-- Antes de aplicar: testar em ambiente separado (desenvolvimento ou prévia), rodar as políticas por papel
-- (supabase/tests) e fazer o teste de restauração de backup. Aplicar só com autorização do responsável.

-- ---------------------------------------------------------------- Venda e pagamento (22.14, T06e)
alter table public.pedidos add column if not exists estorno_ref text;
comment on column public.pedidos.estorno_ref is 'Identificador do estorno no provedor de pagamento.';

-- 22.16: o conteúdo de eventos de pagamento só guarda id, status, valor e moeda. Sem cartão, segredo ou senha.
create or replace function public.conteudo_evento_permitido(c jsonb)
returns boolean
language sql
immutable
as $$
  select c is not null
     and jsonb_typeof(c) = 'object'
     and not exists (
       select 1 from jsonb_object_keys(c) k
       where k !~* '^(id|status|valor|moeda)$'
     );
$$;

alter table public.eventos_pagamento
  add constraint eventos_conteudo_whitelist check (public.conteudo_evento_permitido(conteudo));

-- ---------------------------------------------------------------- Catálogo (22.8, 22.10, P-22, P-26)
alter table public.variantes
  add column if not exists peso_gramas integer check (peso_gramas is null or peso_gramas > 0),
  add column if not exists dimensoes_cm jsonb,
  add column if not exists estoque_minimo integer check (estoque_minimo is null or estoque_minimo >= 0);

-- Custo e despesas ficam em tabela só da gestão. Público não lê custo (22.19).
create table if not exists public.produto_custos (
  produto_id text primary key references public.produtos (id) on delete restrict,
  custo_centavos integer check (custo_centavos is null or custo_centavos >= 0),
  despesa_unitaria_centavos integer check (despesa_unitaria_centavos is null or despesa_unitaria_centavos >= 0),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.movimentos_estoque (
  id uuid primary key default gen_random_uuid(),
  sku text not null references public.variantes (sku) on delete restrict,
  delta integer not null check (delta <> 0),
  tipo text not null check (tipo in ('entrada', 'saida', 'devolucao', 'ajuste', 'reserva', 'baixa', 'liberacao')),
  motivo text not null,
  ator text not null,
  pedido_id uuid references public.pedidos (id) on delete restrict,
  criado_em timestamptz not null default now()
);

-- looks, look_marcadores (hotspots), vitrine_momentos e sessoes: definidos só na 0001, com ids de texto. Não redefinir aqui.

create table if not exists public.cupons (
  codigo text primary key,
  percentual integer check (percentual is null or percentual between 1 and 100),
  valor_centavos integer check (valor_centavos is null or valor_centavos > 0),
  minimo_centavos integer not null default 0,
  inicio timestamptz,
  validade timestamptz not null,
  limite_por_cliente integer check (limite_por_cliente is null or limite_por_cliente > 0),
  categorias text[] not null default '{}',
  ativo boolean not null default false
);

create table if not exists public.configuracoes (
  id boolean primary key default true check (id),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- Expedição: volumes (22.14, P-57)
create table if not exists public.volumes (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete restrict,
  ordem integer not null check (ordem >= 1),
  skus_conferidos text[] not null default '{}',
  fotos jsonb not null default '[]'::jsonb,
  codigo_rastreio text,
  liberado boolean not null default false,
  unique (pedido_id, ordem)
);
alter table public.registros_expedicao add column if not exists volume_id uuid references public.volumes (id) on delete restrict;

create table if not exists public.acessos_expedicao (
  id bigint generated always as identity primary key,
  pedido_id uuid not null references public.pedidos (id) on delete restrict,
  operador text not null,
  acessado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- Atendimento, trocas, financeiro, preferências (20, C-16, C-12)
create table if not exists public.mensagens_atendimento (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.perfis (id) on delete restrict,
  pedido_id uuid references public.pedidos (id) on delete restrict,
  tema text not null check (tema in ('pedido', 'entrega', 'troca', 'pagamento', 'outro')),
  texto text not null check (char_length(texto) between 10 and 1000),
  anexo_nome text,
  anexo_bytes integer check (anexo_bytes is null or anexo_bytes <= 5242880),
  status text not null default 'aberta' check (status in ('aberta', 'respondida')),
  resposta text,
  respondida_por text,
  respondida_em timestamptz,
  criado_em timestamptz not null default now()
);

create table if not exists public.trocas (
  id uuid primary key default gen_random_uuid(),
  protocolo text not null unique,
  cliente_id uuid not null references public.perfis (id) on delete restrict,
  pedido_id uuid not null references public.pedidos (id) on delete restrict,
  sku text not null references public.variantes (sku) on delete restrict,
  quantidade integer not null check (quantidade > 0),
  motivo text not null,
  status text not null default 'solicitada' check (status in ('solicitada', 'em_analise', 'aprovada', 'recusada', 'concluida')),
  criado_em timestamptz not null default now()
);

create table if not exists public.lancamentos_financeiros (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('custo_fixo', 'custo_variavel', 'entrada', 'saida', 'reserva')),
  descricao text not null,
  valor_centavos integer not null check (valor_centavos > 0),
  data date not null,
  ator text not null,
  criado_em timestamptz not null default now()
);

create table if not exists public.preferencias (
  cliente_id uuid primary key references public.perfis (id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  destinatario_id uuid not null references public.perfis (id) on delete cascade,
  origem_tipo text not null,
  origem_id text not null,
  canal text not null check (canal in ('email', 'whatsapp')),
  enviada_em timestamptz,
  criado_em timestamptz not null default now()
);

create table if not exists public.anexos (
  id uuid primary key default gen_random_uuid(),
  dono_tipo text not null,
  dono_id text not null,
  nome text not null,
  bytes integer not null check (bytes > 0 and bytes <= 5242880),
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- Acesso por linha (22.19, 22.20)
-- (looks, look_marcadores, vitrine_momentos e sessoes já têm RLS ligado na 0001.)
alter table public.movimentos_estoque enable row level security;
alter table public.produto_custos enable row level security;
alter table public.cupons enable row level security;
alter table public.configuracoes enable row level security;
alter table public.volumes enable row level security;
alter table public.acessos_expedicao enable row level security;
alter table public.mensagens_atendimento enable row level security;
alter table public.trocas enable row level security;
alter table public.lancamentos_financeiros enable row level security;
alter table public.preferencias enable row level security;
alter table public.notificacoes enable row level security;
alter table public.anexos enable row level security;

-- Só a gestão: custo, estoque, financeiro, configurações, cupons e acessos.
create policy movimentos_gestao on public.movimentos_estoque for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy custos_gestao on public.produto_custos for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy lancamentos_gestao on public.lancamentos_financeiros for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy configuracoes_gestao on public.configuracoes for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy acessos_gestao on public.acessos_expedicao for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy cupons_leitura on public.cupons for select using (ativo or public.tem_papel('gestao'));
create policy cupons_gestao_escrita on public.cupons for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));

-- Vitrine, looks e marcadores: políticas da 0001 (looks_leitura, looks_gestao, marcadores_leitura, marcadores_gestao,
-- vitrine_leitura, vitrine_gestao). Não se repetem aqui.

-- Expedição e atendimento: gestão e expedição leem o que a operação precisa; o cliente só vê o próprio.
create policy volumes_operacao on public.volumes for all
  using (public.tem_papel('gestao') or public.tem_papel('expedicao'))
  with check (public.tem_papel('gestao') or public.tem_papel('expedicao'));
create policy mensagens_dono_ou_gestao on public.mensagens_atendimento for select
  using (cliente_id = auth.uid() or public.tem_papel('gestao'));
create policy mensagens_cliente_envia on public.mensagens_atendimento for insert
  with check (cliente_id = auth.uid());
create policy mensagens_gestao_responde on public.mensagens_atendimento for update
  using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy trocas_dono_ou_gestao on public.trocas for select
  using (cliente_id = auth.uid() or public.tem_papel('gestao'));
create policy trocas_cliente_cria on public.trocas for insert
  with check (cliente_id = auth.uid());
create policy trocas_gestao_atualiza on public.trocas for update
  using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy preferencias_proprias on public.preferencias for all
  using (cliente_id = auth.uid()) with check (cliente_id = auth.uid());
create policy notificacoes_proprias on public.notificacoes for select
  using (destinatario_id = auth.uid() or public.tem_papel('gestao'));
create policy anexos_gestao on public.anexos for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));

-- 22.19: estúdio não grava status 'publicado' em produtos. Publicar é da gestão.
create or replace function public.bloqueia_publicacao_pelo_estudio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'publicado' and not public.tem_papel('gestao') then
    raise exception 'Somente a gestão pode publicar produtos.';
  end if;
  return new;
end;
$$;

create trigger produtos_so_gestao_publica
  before insert or update of status on public.produtos
  for each row execute function public.bloqueia_publicacao_pelo_estudio();

-- ---------------------------------------------------------------- Reserva com bloqueio de linha (T07a)
-- Reserva todas as linhas de uma vez, travando as variantes (FOR UPDATE). Falha sem mudança parcial.
create or replace function public.reservar_estoque(itens jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  v record;
begin
  for item in select * from jsonb_array_elements(itens) loop
    select * into v from public.variantes where sku = item->>'sku' for update;
    if not found or (v.estoque - v.reservado) < (item->>'qty')::integer then
      raise exception 'Sem estoque para %', item->>'sku';
    end if;
  end loop;
  for item in select * from jsonb_array_elements(itens) loop
    update public.variantes set reservado = reservado + (item->>'qty')::integer where sku = item->>'sku';
    insert into public.movimentos_estoque (sku, delta, tipo, motivo, ator)
      values (item->>'sku', (item->>'qty')::integer, 'reserva', 'Reserva na compra', 'sistema');
  end loop;
  return true;
end;
$$;

revoke execute on function public.reservar_estoque(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------- Privilégios de tabela (fim da cadeia)
-- Explícitos, para não depender do padrão do projeto. Ficam aqui, e não na 0001, porque só valem para todas as
-- tabelas depois que todas existem: antes, sessoes, looks e vitrine_momentos (criadas depois do grant) ficavam sem
-- acesso, e as tabelas da 0002 nasceriam com o padrão do Supabase, que pode dar acesso total a anon e authenticated.
-- O visitante anônimo lê só produtos e variantes publicados, looks e momentos publicados e seus marcadores.
-- O usuário autenticado recebe acesso de tabela e as políticas decidem linha a linha.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.variantes, public.looks, public.look_marcadores, public.vitrine_momentos to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- produtos: sem select de tabela, porque ele cobriria custo_centavos (revoke de coluna não corta grant de tabela).
-- Leitura só por colunas, sem o custo. A gestão lê o custo em produto_custos (política custos_gestao).
revoke select on public.produtos from authenticated;
grant select (id, slug, nome, marca, descricao, categoria, departamento, unissex, novidade, status, preco_centavos, atualizado_em)
  on public.produtos to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;
