-- Formulários, versões imutáveis e perguntas (spec 02 e 04).
-- Os modelos do seed não têm dona (nascem antes de existir usuária): owner_id só é nulo quando modelo = true.
create table ninho.formularios (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid references auth.users(id),
  nome            text not null check (char_length(btrim(nome)) > 0),
  descricao       text,
  momento_padrao  ninho.momento,
  modelo          boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (owner_id is not null or modelo)
);
create index on ninho.formularios (owner_id);

create table ninho.formulario_versoes (
  id             uuid primary key default gen_random_uuid(),
  formulario_id  uuid not null references ninho.formularios(id) on delete restrict,
  numero         int not null check (numero > 0),
  publicada_em   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (formulario_id, numero)
);
create unique index um_rascunho_por_formulario on ninho.formulario_versoes (formulario_id) where publicada_em is null;

create table ninho.perguntas (
  id           uuid primary key default gen_random_uuid(),
  versao_id    uuid not null references ninho.formulario_versoes(id) on delete cascade,
  ordem        int not null,
  secao        text,
  texto        text not null,
  ajuda        text,
  tipo         ninho.tipo_pergunta not null,
  opcoes       jsonb,
  obrigatoria  boolean not null default true,
  metrica_id   uuid references ninho.metricas(id),
  demografica  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (not (tipo = 'texto_livre' and metrica_id is not null)),
  check (not (demografica and metrica_id is not null)),
  check (not demografica or tipo = 'escolha_unica'),
  unique (versao_id, ordem)
);
create index on ninho.perguntas (metrica_id);
