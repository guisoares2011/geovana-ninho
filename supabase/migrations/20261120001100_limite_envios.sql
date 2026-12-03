-- Limite de 20 envios por hora por coleta e por IP (spec 05).
-- O IP nunca chega aqui: a Edge Function manda sha256(ip + NINHO_IP_SALT + data). Linhas somem em 24 h.
create table ninho.limite_envios (
  chave      bytea not null,
  coleta_id  uuid not null references ninho.coletas(id) on delete cascade,
  hora       timestamptz not null,
  contagem   int not null default 0,
  primary key (chave, coleta_id, hora)
);
alter table ninho.limite_envios enable row level security;
revoke all on ninho.limite_envios from public, anon, authenticated;

-- Soma um envio e diz se ainda está dentro do limite. Limpa o que tem mais de 24 h.
create function ninho.fn_registrar_envio(p_chave bytea, p_token text, p_limite int default 20)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_coleta uuid;
  v_hora timestamptz := date_trunc('hour', now());
  v_contagem int;
begin
  select id into v_coleta from ninho.coletas where token = p_token;
  if v_coleta is null then
    return true; -- a coleta inexistente é tratada depois, com o erro próprio
  end if;

  delete from ninho.limite_envios where hora < now() - interval '24 hours';

  insert into ninho.limite_envios as l (chave, coleta_id, hora, contagem)
  values (p_chave, v_coleta, v_hora, 1)
  on conflict (chave, coleta_id, hora) do update set contagem = l.contagem + 1
  returning contagem into v_contagem;

  return v_contagem <= p_limite;
end $$;
