# 02 · Modelo de dados

Todas as tabelas ficam no schema `ninho`, com RLS ligado. Só dois papéis entram: o `ninho_api`, com que o backend na Vercel conecta, e a `service_role`; `anon` e `authenticated` não alcançam nada. A hierarquia é empresa → programa → ação → coleta → resposta, e toda coleta aplica uma versão fixa de um formulário.

## Tipos

```sql
create schema if not exists ninho;
revoke all on schema ninho from anon, authenticated;

create type ninho.status_programa as enum ('rascunho', 'ativo', 'encerrado');
create type ninho.tipo_acao       as enum ('encontro', 'vivencia', 'palestra', 'oficina', 'diagnostico', 'pratica');
create type ninho.formato_acao    as enum ('online', 'presencial', 'hibrido');
create type ninho.momento         as enum ('diagnostico', 'pre', 'pos', 'pulso', 'fechamento', 'acompanhamento');
create type ninho.status_coleta   as enum ('agendada', 'aberta', 'fechada');
create type ninho.tipo_escala     as enum ('escala_0_10', 'likert_1_5', 'sim_nao', 'numero', 'categoria');
create type ninho.sentido         as enum ('maior_melhor', 'menor_melhor', 'neutro');
create type ninho.tipo_pergunta   as enum ('escala_0_10', 'likert_1_5', 'sim_nao', 'escolha_unica', 'multipla_escolha', 'numero', 'texto_livre');
```

## Tabelas

Toda tabela tem `id uuid primary key default gen_random_uuid()`, `created_at` e `updated_at timestamptz not null default now()` (com trigger de `updated_at`). Abaixo, só os campos próprios.

```sql
create table ninho.empresas (
  owner_id        uuid not null references auth.users(id),
  nome            text not null,
  sigla           text check (char_length(sigla) <= 3),
  segmento        text,
  cidade          text,
  tamanho_time    int check (tamanho_time > 0),
  modelo_trabalho text,          -- remoto, presencial, híbrido
  logo_path       text,          -- Storage, bucket privado
  observacoes     text,
  metrica_principal text references ninho.metricas(chave)  -- nula = estresse_agora; só métrica com média (gatilho)
);

create table ninho.programas (
  empresa_id          uuid not null references ninho.empresas(id) on delete restrict,
  nome                text not null,
  objetivo            text,
  inicio              date,
  fim                 date,
  status              ninho.status_programa not null default 'rascunho',
  minimo_respostas    int not null default 5 check (minimo_respostas >= 5),
  segredo_pareamento  bytea not null default extensions.gen_random_bytes(32),
  ref_publica         text not null unique default encode(extensions.gen_random_bytes(9), 'base64') -- chave de armazenamento no navegador
);

create table ninho.acoes (
  programa_id  uuid not null references ninho.programas(id) on delete restrict,
  nome         text not null,               -- ex.: "Encontro Nutrir", "Vivência Integração"
  tipo         ninho.tipo_acao not null,
  formato      ninho.formato_acao not null,
  inicio       timestamptz,                 -- nulo = data a definir
  duracao_min  int check (duracao_min > 0),
  lugares      int not null check (lugares > 0),   -- capacidade combinada, não presença
  local        text,
  tema         text,
  ordem        int not null default 0
);

create table ninho.metricas (
  chave        text not null unique,        -- ex.: estresse_agora
  nome         text not null,
  descricao    text,
  tipo_escala  ninho.tipo_escala not null,
  minimo       numeric,
  maximo       numeric,
  sentido      ninho.sentido not null,
  unidade      text,
  dominio      text not null,               -- estresse, sono, foco, energia, satisfacao, pratica...
  opcoes       jsonb,                       -- para categoria: [{"valor":"respiracao","rotulo":"Respiração"}]
  composta     boolean not null default false,
  travada      boolean not null default false  -- vira true na primeira resposta; escala e sentido não mudam mais
);

create table ninho.formularios (
  owner_id        uuid references auth.users(id),   -- nulo só nos modelos do seed: check (owner_id is not null or modelo)
  nome            text not null,
  descricao       text,
  momento_padrao  ninho.momento,
  modelo          boolean not null default false
);

create table ninho.formulario_versoes (
  formulario_id  uuid not null references ninho.formularios(id) on delete restrict,
  numero         int not null,
  publicada_em   timestamptz,               -- nulo = rascunho (no máximo um rascunho por formulário)
  unique (formulario_id, numero)
);
create unique index um_rascunho_por_formulario on ninho.formulario_versoes (formulario_id) where publicada_em is null;

create table ninho.perguntas (
  versao_id    uuid not null references ninho.formulario_versoes(id) on delete cascade,
  ordem        int not null,
  secao        text,
  texto        text not null,
  ajuda        text,
  tipo         ninho.tipo_pergunta not null,
  opcoes       jsonb,                       -- escolha única/múltipla
  obrigatoria  boolean not null default true,
  metrica_id   uuid references ninho.metricas(id),
  demografica  boolean not null default false,
  check (not (tipo = 'texto_livre' and metrica_id is not null)),
  check (not (demografica and metrica_id is not null)),
  unique (versao_id, ordem)
);

create table ninho.coletas (
  acao_id              uuid not null references ninho.acoes(id) on delete restrict,
  versao_id            uuid not null references ninho.formulario_versoes(id),
  momento              ninho.momento not null,
  token                text not null unique,       -- 10 caracteres, alfabeto sem ambíguos
  abre_em              timestamptz,
  fecha_em             timestamptz,
  status_manual        ninho.status_coleta,        -- sobrepõe a janela quando definido
  pareia               boolean not null default true,
  consentimento_texto  text not null,
  limite_respostas     int check (limite_respostas > 0)
);
-- só versões publicadas podem ser usadas: trigger before insert/update confere publicada_em is not null

create table ninho.respostas (
  coleta_id      uuid not null references ninho.coletas(id) on delete restrict,
  aparelho_hash  bytea,                    -- hmac(uuid do aparelho, segredo_pareamento do programa)
  enviada_em     timestamptz not null default now(),
  duracao_seg    int
);
create index on ninho.respostas (coleta_id);
create index on ninho.respostas (coleta_id, aparelho_hash);

create table ninho.respostas_itens (
  resposta_id   uuid not null references ninho.respostas(id) on delete cascade,
  pergunta_id   uuid not null references ninho.perguntas(id),
  metrica_id    uuid references ninho.metricas(id),  -- copiada da pergunta no envio
  valor_num     numeric,
  valor_texto   text,
  valor_opcoes  text[],
  unique (resposta_id, pergunta_id)
);
create index on ninho.respostas_itens (metrica_id);

create table ninho.indicadores_externos (
  programa_id  uuid not null references ninho.programas(id) on delete cascade,
  nome         text not null,     -- indicador de entrega definido pela empresa (fuse)
  valor        numeric not null,
  data_ref     date not null,
  fonte        text
);

-- Sem tabela de tokens do MCP: o acesso do Claude é OAuth do Supabase Auth (spec 07, decisão de 20/11/2026).

create table ninho.auditoria (
  ator    text not null,       -- 'geovana', 'mcp:<nome do token>', 'sistema'
  acao    text not null,       -- 'coleta.abrir', 'coleta.fechar', 'mcp.dados_relatorio'...
  alvo    text,                -- id afetado
  quando  timestamptz not null default now(),
  extra   jsonb
);

create table ninho.configuracoes (
  owner_id               uuid primary key references auth.users(id),
  consentimento_padrao   text not null,
  retencao_meses         int not null default 36,
  updated_at             timestamptz not null default now()
);
```

Tabelas auxiliares:

- `ninho.limite_envios (chave bytea, coleta_id, hora, contagem)`: contador do limite de envios; a chave é `sha256(ip + NINHO_IP_SALT + data)` e as linhas somem em 24 h (spec 05).
- `ninho.agregados_arquivados (coleta_id, metrica_id, n, media, mediana, minimo, maximo, arquivado_em)`: agregados guardados antes de apagar respostas vencidas (spec 09).

## Status da coleta

O status mostrado vem de uma função, não de coluna gravada:

```sql
create function ninho.status_coleta(c ninho.coletas) returns ninho.status_coleta
language sql stable as $$
  select coalesce(
    c.status_manual,
    case
      when c.abre_em is not null and now() < c.abre_em then 'agendada'
      when c.fecha_em is not null and now() >= c.fecha_em then 'fechada'
      when c.abre_em is null then 'agendada'
      else 'aberta'
    end::ninho.status_coleta)
$$;
```

## RLS e permissões

```sql
alter table ninho.empresas enable row level security;
-- repetir para todas as tabelas.
revoke all on all tables in schema ninho from anon, authenticated;
revoke all on all functions in schema ninho from anon, authenticated, public;
grant usage on schema ninho to service_role;
grant all on all tables in schema ninho to service_role;
grant execute on all functions in schema ninho to service_role;
```

O backend conecta com o papel `ninho_api` (migração `20261203000100_papel_ninho_api.sql`, decisão de 03/12/2026). Ele não herda `service_role` nem `postgres`, não ignora RLS e não alcança `auth`, `storage`, `public` (Sabiá) nem `ninho.limite_envios`. A senha fica fora das migrações (RUNBOOK §2).

| Tabelas | `ninho_api` pode |
| --- | --- |
| `empresas`, `programas`, `acoes`, `metricas`, `formularios`, `formulario_versoes`, `perguntas`, `coletas`, `indicadores_externos`, `configuracoes` | `select`, `insert`, `update` (e `delete` só em `perguntas`, para o rascunho) |
| `respostas`, `respostas_itens`, `agregados_arquivados` | `select`; respostas só entram por `fn_registrar_resposta` (`security definer`) |
| `auditoria` | `insert` |
| `limite_envios` | nada; só `fn_registrar_envio` (`security definer`) |
| Funções do schema `ninho` | `execute` (também nas futuras, por `alter default privileges`) |

Cada tabela tem uma única policy, `ninho_api`, `for all to ninho_api using (true)`: o RLS continua ligado, e o que o papel faz em cada tabela é limitado pelos grants acima. Tabela nova precisa, na mesma migração, dos grants do `ninho_api` e da policy.

## Gatilhos

- `metricas.travada` vira `true` no primeiro `respostas_itens` com aquela métrica; um gatilho impede mudar `tipo_escala`, `minimo`, `maximo` e `sentido` de métrica travada.
- `perguntas` de versão publicada não aceitam insert, update nem delete.
- `respostas_itens.metrica_id` é copiado de `perguntas.metrica_id` no insert.

## Funções de leitura

Descritas na spec 06. Todas recebem `owner_id`, conferem que o alvo pertence a ele e aplicam o mínimo de respostas do programa.
