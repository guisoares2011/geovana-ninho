-- Catálogo de métricas (spec 04). Global: serve a todas as empresas.
create table ninho.metricas (
  id           uuid primary key default gen_random_uuid(),
  chave        text not null unique check (chave ~ '^[a-z][a-z0-9_]*$'),
  nome         text not null,
  descricao    text,
  tipo_escala  ninho.tipo_escala not null,
  minimo       numeric,
  maximo       numeric,
  sentido      ninho.sentido not null,
  unidade      text,
  dominio      text not null,
  opcoes       jsonb,
  composta     boolean not null default false,
  travada      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (minimo is null or maximo is null or minimo < maximo),
  check ((tipo_escala = 'categoria') = (opcoes is not null)),
  check (opcoes is null or jsonb_typeof(opcoes) = 'array')
);
