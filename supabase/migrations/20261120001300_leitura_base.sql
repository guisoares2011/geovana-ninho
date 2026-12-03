-- Peças comuns das funções de leitura (spec 06). Toda checagem de dono e todo corte por mínimo passam por aqui.

-- Confere o dono do programa e devolve o mínimo de respostas (nunca abaixo de 5).
create function ninho._checar_programa(p_owner uuid, p_programa uuid)
returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_min int;
begin
  select e.owner_id, p.minimo_respostas into v_owner, v_min
  from ninho.programas p join ninho.empresas e on e.id = p.empresa_id
  where p.id = p_programa;
  if v_owner is null then
    perform ninho._erro('nao_encontrado', 'Programa não encontrado.');
  elsif v_owner <> p_owner then
    perform ninho._erro('sem_permissao', 'Este programa não é seu.');
  end if;
  return greatest(v_min, 5);
end $$;

-- Confere o dono da ação e devolve o programa.
create function ninho._checar_acao(p_owner uuid, p_acao uuid)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_programa uuid;
begin
  select e.owner_id, a.programa_id into v_owner, v_programa
  from ninho.acoes a
  join ninho.programas p on p.id = a.programa_id
  join ninho.empresas e on e.id = p.empresa_id
  where a.id = p_acao;
  if v_owner is null then
    perform ninho._erro('nao_encontrado', 'Ação não encontrada.');
  elsif v_owner <> p_owner then
    perform ninho._erro('sem_permissao', 'Esta ação não é sua.');
  end if;
  return v_programa;
end $$;

-- Confere o dono da coleta e devolve o programa.
create function ninho._checar_coleta(p_owner uuid, p_coleta uuid)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_acao uuid;
begin
  select acao_id into v_acao from ninho.coletas where id = p_coleta;
  if v_acao is null then
    perform ninho._erro('nao_encontrado', 'Coleta não encontrada.');
  end if;
  return ninho._checar_acao(p_owner, v_acao);
end $$;

-- Valor com a regra do mínimo: abaixo dele, nem o n aparece.
create function ninho._valor(p_n bigint, p_media numeric, p_min int)
returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when p_n is null or p_n < greatest(p_min, 5)
      then jsonb_build_object('n', null, 'media', null, 'suprimido', true)
    else jsonb_build_object('n', p_n, 'media', round(p_media, 2), 'suprimido', false)
  end
$$;

create function ninho._metrica_ref(m ninho.metricas)
returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'chave', m.chave, 'nome', m.nome, 'sentido', m.sentido,
    'minimo', m.minimo, 'maximo', m.maximo, 'tipoEscala', m.tipo_escala)
$$;

create function ninho._coleta_ref(p_coleta uuid)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'momento', c.momento, 'acao', jsonb_build_object('id', a.id, 'nome', a.nome))
  from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
  where c.id = p_coleta
$$;

-- Coleta mais recente de um momento numa ação.
create function ninho._coleta_da_acao(p_acao uuid, p_momento ninho.momento)
returns uuid
language sql stable set search_path = '' as $$
  select id from ninho.coletas where acao_id = p_acao and momento = p_momento
  order by created_at desc limit 1
$$;

-- Métricas numéricas (as que têm média).
create function ninho._metrica_numerica(p_tipo ninho.tipo_escala)
returns boolean
language sql immutable set search_path = '' as $$
  select p_tipo in ('escala_0_10', 'likert_1_5', 'sim_nao', 'numero')
$$;
