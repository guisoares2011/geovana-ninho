-- Hierarquia empresa → programa → ação (spec 02).
create table ninho.empresas (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users(id),
  nome            text not null check (char_length(btrim(nome)) > 0),
  sigla           text check (char_length(sigla) <= 3),
  segmento        text,
  cidade          text,
  tamanho_time    int check (tamanho_time > 0),
  modelo_trabalho text,
  logo_path       text,
  observacoes     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on ninho.empresas (owner_id);

create table ninho.programas (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references ninho.empresas(id) on delete restrict,
  nome                text not null check (char_length(btrim(nome)) > 0),
  objetivo            text,
  inicio              date,
  fim                 date,
  status              ninho.status_programa not null default 'rascunho',
  minimo_respostas    int not null default 5 check (minimo_respostas >= 5),
  segredo_pareamento  bytea not null default extensions.gen_random_bytes(32),
  -- Chave do identificador do aparelho no navegador (base64url, sem / nem +).
  ref_publica         text not null unique default translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_'),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (fim is null or inicio is null or fim >= inicio)
);
create index on ninho.programas (empresa_id);

create table ninho.acoes (
  id           uuid primary key default gen_random_uuid(),
  programa_id  uuid not null references ninho.programas(id) on delete restrict,
  nome         text not null check (char_length(btrim(nome)) > 0),
  tipo         ninho.tipo_acao not null,
  formato      ninho.formato_acao not null,
  inicio       timestamptz,
  duracao_min  int check (duracao_min > 0),
  lugares      int not null check (lugares > 0),
  local        text,
  tema         text,
  ordem        int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on ninho.acoes (programa_id);
create index on ninho.acoes (inicio);
