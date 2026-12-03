-- Blocos usados pelos panoramas do programa e da empresa (spec 06): encontros em sequência, efeito médio
-- por encontro e diagnóstico × fechamento, sempre só com coletas fechadas.

-- Ações com pré e pós, em ordem. `liberado` = as duas coletas fechadas; só então vem o antes e depois.
create function ninho._encontros_programa(p_owner uuid, p_programa uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'acao', jsonb_build_object('id', x.id, 'nome', x.nome, 'inicio', x.inicio),
           'liberado', x.liberado,
           'metricas', case when x.liberado then ninho.fn_antes_depois(p_owner, x.pre, x.pos, null) else '[]'::jsonb end)
         order by x.inicio nulls last, x.ordem, x.nome), '[]'::jsonb)
  from (
    select a.id, a.nome, a.inicio, a.ordem, c.pre, c.pos,
           ninho._coleta_fechada(c.pre) and ninho._coleta_fechada(c.pos) as liberado
    from ninho.acoes a
    cross join lateral (
      select ninho._coleta_da_acao(a.id, 'pre') as pre, ninho._coleta_da_acao(a.id, 'pos') as pos
    ) c
    where a.programa_id = p_programa and c.pre is not null and c.pos is not null
  ) x
$$;

-- Efeito médio por encontro, por métrica: média das variações dos encontros liberados (cada encontro pesa igual).
-- Só entram variações visíveis (os dois lados com o mínimo), então nada protegido pode ser deduzido do resultado.
-- `acoes` = encontros que entraram; `total` = encontros liberados que mediram a métrica.
create function ninho._efeito_medio(p_encontros jsonb)
returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'metrica', y.metrica,
           'variacao', y.variacao,
           'melhora', case
             when y.variacao is null or y.sentido = 'neutro' then null
             when y.sentido = 'menor_melhor' then y.variacao < 0
             else y.variacao > 0 end,
           'acoes', y.acoes,
           'total', y.total)
         order by y.ordem, y.chave), '[]'::jsonb)
  from (
    select it -> 'metrica' ->> 'chave' as chave,
           (array_agg(it -> 'metrica'))[1] as metrica,
           min(it -> 'metrica' ->> 'sentido') as sentido,
           round(avg((it ->> 'variacao')::numeric), 2) as variacao,
           count(*) filter (where jsonb_typeof(it -> 'variacao') = 'number') as acoes,
           count(*) as total,
           min(m.ord) as ordem
    from jsonb_array_elements(p_encontros) e(enc)
    cross join lateral jsonb_array_elements(enc -> 'metricas') with ordinality m(it, ord)
    where (enc ->> 'liberado')::boolean
    group by 1
  ) y
$$;

-- Diagnóstico × fechamento do programa: primeiro diagnóstico contra o último fechamento, os dois fechados.
-- estado: sem_diagnostico | sem_fechamento | aguardando (alguma coleta aberta ou agendada) | pronto.
create function ninho._diagnostico_fechamento_liberado(p_owner uuid, p_programa uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_diag uuid;
  v_fech uuid;
begin
  select c.id into v_diag from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
  where a.programa_id = p_programa and c.momento = 'diagnostico' order by c.created_at limit 1;
  select c.id into v_fech from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
  where a.programa_id = p_programa and c.momento = 'fechamento' order by c.created_at desc limit 1;

  if v_diag is null then
    return jsonb_build_object('estado', 'sem_diagnostico', 'itens', '[]'::jsonb);
  elsif v_fech is null then
    return jsonb_build_object('estado', 'sem_fechamento', 'itens', '[]'::jsonb);
  elsif not (ninho._coleta_fechada(v_diag) and ninho._coleta_fechada(v_fech)) then
    return jsonb_build_object('estado', 'aguardando', 'itens', '[]'::jsonb);
  end if;
  return jsonb_build_object('estado', 'pronto', 'itens', ninho.fn_antes_depois(p_owner, v_diag, v_fech, null));
end $$;

-- Contagens de um conjunto de programas (contagens não são suprimidas, como a adesão).
create function ninho._numeros_programas(p_programas uuid[])
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'acoes', (select jsonb_build_object('total', count(*), 'realizadas', count(*) filter (where a.inicio <= now()))
                from ninho.acoes a where a.programa_id = any(p_programas)),
    'coletas', count(x.id),
    'respostas', coalesce(sum(x.respostas), 0),
    'lugares', coalesce(sum(x.lugares), 0),
    'adesao', case when sum(x.lugares) > 0 then round(sum(x.respostas)::numeric / sum(x.lugares), 2) end)
  from (
    select c.id, a.lugares, (select count(*) from ninho.respostas r where r.coleta_id = c.id) as respostas
    from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
    where a.programa_id = any(p_programas)
  ) x
$$;
