-- Bossa · esquema inicial do Supabase.
-- STATUS: NÃO APLICADO. Escrito para revisão. Antes de aplicar em qualquer projeto real:
--   1. Confirmar o projeto e o ambiente (desenvolvimento, prévia ou produção separados).
--   2. Testar em ambiente separado, incluindo o teste de restauração de backup (guia, página 22).
--   3. Autorização expressa do responsável (criar projeto gera custo).
-- Princípio: o público nunca recebe credenciais de serviço. Acesso por linha em todas as tabelas expostas.

create extension if not exists pgcrypto;

create type public.app_role as enum ('cliente', 'gestao', 'expedicao', 'estudio');
create type public.payment_status as enum ('pendente', 'aprovado', 'recusado', 'expirado', 'estornado');
create type public.fulfillment_status as enum ('a_separar', 'em_separacao', 'embalado', 'enviado', 'entregue', 'cancelado');
create type public.product_status as enum ('rascunho', 'publicado', 'arquivado');
create type public.content_status as enum (
  'na_fila', 'gerando', 'pronto_para_revisao', 'aprovado', 'rejeitado', 'agendado', 'publicado', 'falhou'
);
create type public.campaign_status as enum (
  'rascunho', 'aguardando_aprovacao', 'aprovada', 'ativa', 'pausada', 'bloqueada'
);

-- Contas. A tabela auth.users do Supabase guarda a senha; esta tabela guarda o perfil e os papéis.
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 120),
  papeis public.app_role[] not null default array['cliente']::public.app_role[],
  criado_em timestamptz not null default now()
);

create table public.enderecos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.perfis (id) on delete cascade,
  rotulo text not null,
  cep char(8) not null check (cep ~ '^[0-9]{8}$'),
  logradouro text not null,
  numero text not null,
  complemento text,
  bairro text not null,
  cidade text not null,
  uf char(2) not null
);

-- Ids do catálogo (produtos, looks, momentos da vitrine e as FKs que apontam para eles) são texto: o app usa ids
-- como 'p-camisa-linho' e 'look-linho' (lib/data/seed.ts). O slug é a URL, único e separado do id.
-- Ids gerados pelo banco (pedidos, perfis, volumes etc.) continuam uuid.
create table public.produtos (
  id text primary key,
  slug text not null unique,
  nome text not null,
  marca text not null default 'Bossa',
  descricao text not null default '',
  categoria text not null,
  departamento text not null check (departamento in ('feminino', 'masculino', 'complementos')),
  unissex boolean not null default false,
  novidade boolean not null default false,
  status public.product_status not null default 'rascunho',
  preco_centavos integer not null check (preco_centavos >= 0),
  custo_centavos integer check (custo_centavos is null or custo_centavos >= 0),
  atualizado_em timestamptz not null default now()
);

create table public.variantes (
  sku text primary key,
  produto_id text not null references public.produtos (id) on delete restrict,
  cor text,
  tamanho text,
  volume text,
  estoque integer not null default 0 check (estoque >= 0),
  reservado integer not null default 0 check (reservado >= 0),
  check (reservado <= estoque)
);

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity (start with 1040) unique,
  cliente_id uuid not null references public.perfis (id) on delete restrict,
  subtotal_centavos integer not null check (subtotal_centavos >= 0),
  desconto_centavos integer not null default 0 check (desconto_centavos >= 0),
  frete_centavos integer not null default 0 check (frete_centavos >= 0),
  total_centavos integer not null check (total_centavos >= 0),
  endereco jsonb not null,
  forma_pagamento text not null check (forma_pagamento in ('pix', 'cartao')),
  status_pagamento public.payment_status not null default 'pendente',
  status_expedicao public.fulfillment_status not null default 'a_separar',
  chave_idempotencia text not null unique,
  referencia_provedor text,
  reserva_expira_em timestamptz,
  estoque_baixado boolean not null default false,
  conciliacao_pendente boolean not null default false,
  criado_em timestamptz not null default now()
);

-- Itens guardam cópia de nome e preço: mudança futura no catálogo não altera pedido antigo.
create table public.itens_pedido (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete restrict,
  sku text not null references public.variantes (sku) on delete restrict,
  nome_produto text not null,
  opcoes text not null,
  preco_unitario_centavos integer not null check (preco_unitario_centavos >= 0),
  quantidade integer not null check (quantidade between 1 and 10)
);

-- Avisos do provedor: a chave única impede processar o mesmo evento duas vezes.
create table public.eventos_pagamento (
  id_evento text primary key,
  pedido_id uuid references public.pedidos (id) on delete restrict,
  recebido_em timestamptz not null default now(),
  conteudo jsonb not null default '{}'::jsonb
);

create table public.registros_expedicao (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null unique references public.pedidos (id) on delete restrict,
  skus_conferidos text[] not null default '{}',
  fotos jsonb not null default '[]'::jsonb,
  liberado boolean not null default false,
  codigo_rastreio text,
  atualizado_em timestamptz not null default now(),
  -- Liberar para envio exige conferência e fotos mínimas gravadas. Vale para qualquer escrita, inclusive da expedição.
  check (not liberado or (cardinality(skus_conferidos) >= 1 and jsonb_array_length(fotos) >= 3))
);

create table public.tarefas_conteudo (
  id uuid primary key default gen_random_uuid(),
  produto_id text references public.produtos (id) on delete set null,
  status public.content_status not null default 'na_fila',
  canais text[] not null default '{}',
  versoes jsonb not null default '[]'::jsonb,
  refacoes_usadas integer not null default 0 check (refacoes_usadas in (0, 1)),
  aprovado_por text,
  agendado_para timestamptz,
  criado_em timestamptz not null default now()
);

create table public.campanhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  canal text not null check (canal in ('google_ads', 'meta_ads')),
  produto_id text references public.produtos (id) on delete set null,
  objetivo text not null default '',
  publico text not null default '',
  orcamento_diario_centavos integer not null default 0 check (orcamento_diario_centavos >= 0),
  autorizacao jsonb,
  status public.campaign_status not null default 'rascunho',
  motivo_status text
);

create table public.auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  quem text not null,
  area text not null,
  descricao text not null
);

-- Funções de papel. security definer só para leitura do próprio papel.
create or replace function public.tem_papel(papel public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfis p
    where p.id = auth.uid() and papel = any (p.papeis)
  );
$$;

-- Ativação de Row Level Security em todas as tabelas expostas.
alter table public.perfis enable row level security;
alter table public.enderecos enable row level security;
alter table public.produtos enable row level security;
alter table public.variantes enable row level security;
alter table public.pedidos enable row level security;
alter table public.itens_pedido enable row level security;
alter table public.eventos_pagamento enable row level security;
alter table public.registros_expedicao enable row level security;
alter table public.tarefas_conteudo enable row level security;
alter table public.campanhas enable row level security;
alter table public.auditoria enable row level security;

-- Privilégios explícitos de tabela: não ficam aqui. Estão no fim de 0002_conta_gestao.sql, depois que todas as
-- tabelas da cadeia existem (um grant feito antes de sessoes, looks e vitrine_momentos não as alcançaria).

-- Vitrine: qualquer visitante lê apenas produtos publicados.
create policy produtos_publicos_leitura on public.produtos
  for select using (status = 'publicado' or public.tem_papel('gestao'));
create policy produtos_gestao_escrita on public.produtos
  for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
-- Variantes só são visíveis quando o produto está publicado (ou para a gestão). Rascunho não vaza estoque.
create policy variantes_leitura on public.variantes
  for select using (
    exists (
      select 1 from public.produtos p
      where p.id = produto_id and (p.status = 'publicado' or public.tem_papel('gestao'))
    )
  );
create policy variantes_gestao_escrita on public.variantes
  for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));

-- Perfil: cada um vê e altera o próprio perfil; a gestão lê todos.
create policy perfis_proprio on public.perfis
  for select using (id = auth.uid() or public.tem_papel('gestao'));
create policy perfis_proprio_update on public.perfis
  for update using (id = auth.uid()) with check (id = auth.uid() and papeis = (select papeis from public.perfis where id = auth.uid()));

-- Endereços: só o dono. A expedição não lê endereço pela tabela (usa a visão do pedido, a definir).
create policy enderecos_dono on public.enderecos
  for all using (cliente_id = auth.uid()) with check (cliente_id = auth.uid());

-- Pedidos: o cliente vê os próprios; gestão e expedição veem todos (expedição sem preço: a definir na visão).
create policy pedidos_dono_leitura on public.pedidos
  for select using (cliente_id = auth.uid() or public.tem_papel('gestao') or public.tem_papel('expedicao'));
create policy pedidos_gestao_escrita on public.pedidos
  for update using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy itens_leitura on public.itens_pedido
  for select using (
    exists (select 1 from public.pedidos o where o.id = pedido_id and (o.cliente_id = auth.uid() or public.tem_papel('gestao') or public.tem_papel('expedicao')))
  );

-- Pagamentos e expedição: nenhum cliente escreve. Escrita só pelo servidor (chave de serviço, que ignora RLS).
create policy eventos_gestao on public.eventos_pagamento for select using (public.tem_papel('gestao'));
create policy expedicao_leitura on public.registros_expedicao
  for select using (public.tem_papel('gestao') or public.tem_papel('expedicao'));
create policy expedicao_escrita on public.registros_expedicao
  for all using (public.tem_papel('gestao') or public.tem_papel('expedicao'))
  with check (public.tem_papel('gestao') or public.tem_papel('expedicao'));

-- Estúdio: lê e escreve somente conteúdo e campanhas. Não tem acesso a pedidos, endereços nem expedição.
create policy conteudo_estudio on public.tarefas_conteudo
  for all using (public.tem_papel('estudio') or public.tem_papel('gestao'))
  with check (public.tem_papel('estudio') or public.tem_papel('gestao'));
-- Campanhas: a gestão aprova, autoriza a verba e ativa. O estúdio lê todas, mas só cria e edita
-- rascunhos sem verba nem autorização. Nenhuma linha do estúdio pode ir para 'ativa' ou mudar a verba.
create policy campanhas_gestao on public.campanhas
  for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy campanhas_estudio_leitura on public.campanhas
  for select using (public.tem_papel('estudio'));
create policy campanhas_estudio_criacao on public.campanhas
  for insert with check (
    public.tem_papel('estudio') and status in ('rascunho', 'aguardando_aprovacao')
    and autorizacao is null and orcamento_diario_centavos = 0
  );
create policy campanhas_estudio_edicao on public.campanhas
  for update using (
    public.tem_papel('estudio') and status in ('rascunho', 'aguardando_aprovacao')
  ) with check (
    public.tem_papel('estudio') and status in ('rascunho', 'aguardando_aprovacao')
    and autorizacao is null and orcamento_diario_centavos = 0
  );

-- Auditoria: só a gestão lê. Gravação pelo servidor.
create policy auditoria_gestao on public.auditoria for select using (public.tem_papel('gestao'));

-- Reserva de estoque e baixa acontecem em função transacional, nunca pelo cliente.
-- (função a implementar com SELECT ... FOR UPDATE nas variantes, espelhando lib/domain/stock.ts)

-- Sessões revogáveis (guia, página 22). O cookie leva o id da sessão; o servidor confere se ela
-- não foi revogada a cada requisição. Encerrar uma ou todas grava revogada_em. Escrita só pelo servidor.
alter table public.perfis add column if not exists desativada_em timestamptz;

create table if not exists public.sessoes (
  id text primary key,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  criada_em timestamptz not null default now(),
  revogada_em timestamptz
);

alter table public.sessoes enable row level security;
create policy sessoes_dono_leitura on public.sessoes
  for select using (usuario_id = auth.uid());

-- Vitrine e looks (HOM-13 e item 22.10). Ordem, enquadramento e coordenadas relativas por tela.
-- look_marcadores são os hotspots do look (uma linha por número). Única definição: a 0002 não cria outra.
-- Foco da foto em percentual (0 a 100). Enquadramento: escala de 1 a 3 e deslocamento de -0,5 a 0,5.
-- Coordenadas dos números: fração da imagem (0 a 1). Celular vazio = usa as coordenadas do computador.
create table public.vitrine_momentos (
  id text primary key,
  produto_id text not null references public.produtos (id) on delete restrict,
  ordem smallint not null unique deferrable initially deferred check (ordem between 1 and 4),
  texto_alternativo text not null,
  titulo text,
  subtitulo text,
  publicado boolean not null default false,
  foco_computador_x numeric(5,2) not null default 50 check (foco_computador_x between 0 and 100),
  foco_computador_y numeric(5,2) not null default 50 check (foco_computador_y between 0 and 100),
  foco_celular_x numeric(5,2) not null default 50 check (foco_celular_x between 0 and 100),
  foco_celular_y numeric(5,2) not null default 50 check (foco_celular_y between 0 and 100),
  atualizado_em timestamptz not null default now()
);

create table public.looks (
  id text primary key,
  titulo text not null check (char_length(titulo) between 1 and 120),
  texto_alternativo text not null,
  arte text not null,
  ordem integer not null default 0,
  publicado boolean not null default false,
  versao_movel_conferida boolean not null default false,
  enquadramento_escala numeric(4,2) not null default 1 check (enquadramento_escala between 1 and 3),
  enquadramento_x numeric(4,3) not null default 0 check (enquadramento_x between -0.5 and 0.5),
  enquadramento_y numeric(4,3) not null default 0 check (enquadramento_y between -0.5 and 0.5),
  celular_escala numeric(4,2) check (celular_escala is null or celular_escala between 1 and 3),
  celular_x numeric(4,3) check (celular_x is null or celular_x between -0.5 and 0.5),
  celular_y numeric(4,3) check (celular_y is null or celular_y between -0.5 and 0.5),
  atualizado_em timestamptz not null default now(),
  -- Enquadramento do celular é tudo ou nada.
  check ((celular_escala is null) = (celular_x is null) and (celular_x is null) = (celular_y is null)),
  -- Look publicado exige a conferência da versão móvel (P-34), também no banco.
  check (publicado = false or versao_movel_conferida = true)
);

create table public.look_marcadores (
  look_id text not null references public.looks (id) on delete cascade,
  numero smallint not null check (numero between 1 and 99),
  produto_id text not null references public.produtos (id) on delete restrict,
  x numeric(5,4) not null check (x between 0 and 1),
  y numeric(5,4) not null check (y between 0 and 1),
  celular_x numeric(5,4) check (celular_x is null or celular_x between 0 and 1),
  celular_y numeric(5,4) check (celular_y is null or celular_y between 0 and 1),
  primary key (look_id, numero),
  check ((celular_x is null) = (celular_y is null))
);

alter table public.vitrine_momentos enable row level security;
alter table public.looks enable row level security;
alter table public.look_marcadores enable row level security;

-- Vitrine e looks publicados são leitura pública. Escrita só da gestão.
create policy vitrine_leitura on public.vitrine_momentos
  for select using (publicado or public.tem_papel('gestao'));
create policy vitrine_gestao on public.vitrine_momentos
  for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy looks_leitura on public.looks
  for select using (publicado or public.tem_papel('gestao'));
create policy looks_gestao on public.looks
  for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
create policy marcadores_leitura on public.look_marcadores
  for select using (
    exists (select 1 from public.looks l where l.id = look_id and (l.publicado or public.tem_papel('gestao')))
  );
create policy marcadores_gestao on public.look_marcadores
  for all using (public.tem_papel('gestao')) with check (public.tem_papel('gestao'));
