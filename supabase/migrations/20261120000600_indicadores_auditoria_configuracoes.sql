-- Indicadores externos, auditoria e configurações (spec 02).
-- Sem tabela de tokens do MCP: o MCP usa OAuth 2.1 do Supabase Auth, como o Sabiá (decisão de 20/11/2026).
create table ninho.indicadores_externos (
  id           uuid primary key default gen_random_uuid(),
  programa_id  uuid not null references ninho.programas(id) on delete cascade,
  nome         text not null,
  valor        numeric not null,
  data_ref     date not null,
  fonte        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on ninho.indicadores_externos (programa_id);

create table ninho.auditoria (
  id      uuid primary key default gen_random_uuid(),
  ator    text not null,
  acao    text not null,
  alvo    text,
  quando  timestamptz not null default now(),
  extra   jsonb
);
create index on ninho.auditoria (quando);

create table ninho.configuracoes (
  owner_id               uuid primary key references auth.users(id),
  consentimento_padrao   text not null,
  retencao_meses         int not null default 36 check (retencao_meses > 0),
  updated_at             timestamptz not null default now()
);
