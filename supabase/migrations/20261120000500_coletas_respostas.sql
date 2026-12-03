-- Coletas, respostas e itens (spec 02 e 05).

-- Token de 10 caracteres no alfabeto sem ambíguos (54 símbolos, ≈ 57 bits).
-- Amostragem por rejeição para não enviesar: só bytes < 216 (= 54 × 4).
create function ninho.gerar_token_coleta() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alfabeto constant text := '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
  token text := '';
  bytes bytea;
  b int;
  i int;
begin
  while char_length(token) < 10 loop
    bytes := extensions.gen_random_bytes(16);
    for i in 0..15 loop
      b := get_byte(bytes, i);
      if b < 216 and char_length(token) < 10 then
        token := token || substr(alfabeto, (b % 54) + 1, 1);
      end if;
    end loop;
  end loop;
  return token;
end $$;

create table ninho.coletas (
  id                   uuid primary key default gen_random_uuid(),
  acao_id              uuid not null references ninho.acoes(id) on delete restrict,
  versao_id            uuid not null references ninho.formulario_versoes(id),
  momento              ninho.momento not null,
  token                text not null unique default ninho.gerar_token_coleta()
                         check (token ~ '^[23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ]{10}$'),
  abre_em              timestamptz,
  fecha_em             timestamptz,
  status_manual        ninho.status_coleta,
  pareia               boolean not null default true,
  consentimento_texto  text not null,
  limite_respostas     int check (limite_respostas > 0),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (abre_em is null or fecha_em is null or abre_em < fecha_em)
);
create index on ninho.coletas (acao_id);

-- Sem nome, e-mail, IP, user agent nem localização. O aparelho só como HMAC por programa.
create table ninho.respostas (
  id             uuid primary key default gen_random_uuid(),
  coleta_id      uuid not null references ninho.coletas(id) on delete restrict,
  aparelho_hash  bytea,
  enviada_em     timestamptz not null default now(),
  duracao_seg    int check (duracao_seg >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on ninho.respostas (coleta_id);
create index on ninho.respostas (coleta_id, aparelho_hash);
create index on ninho.respostas (enviada_em);

create table ninho.respostas_itens (
  id            uuid primary key default gen_random_uuid(),
  resposta_id   uuid not null references ninho.respostas(id) on delete cascade,
  pergunta_id   uuid not null references ninho.perguntas(id),
  metrica_id    uuid references ninho.metricas(id),
  valor_num     numeric,
  valor_texto   text check (char_length(valor_texto) <= 1000),
  valor_opcoes  text[],
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (resposta_id, pergunta_id)
);
create index on ninho.respostas_itens (metrica_id);
create index on ninho.respostas_itens (pergunta_id);
