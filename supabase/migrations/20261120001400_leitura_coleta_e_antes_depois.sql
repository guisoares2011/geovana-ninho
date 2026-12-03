-- fn_resumo_coleta, fn_antes_depois e fn_antes_depois_acao (spec 06).

create function ninho.fn_resumo_coleta(p_owner uuid, p_coleta uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_min int;
  v_n int;
  v_lugares int;
  v_metricas jsonb;
begin
  v_min := ninho._checar_programa(p_owner, ninho._checar_coleta(p_owner, p_coleta));

  select count(*) into v_n from ninho.respostas where coleta_id = p_coleta;
  select a.lugares into v_lugares from ninho.coletas c join ninho.acoes a on a.id = c.acao_id where c.id = p_coleta;

  select coalesce(jsonb_agg(
           case when x.n >= v_min then jsonb_build_object(
             'metrica', ninho._metrica_ref(x.m), 'n', x.n, 'media', round(x.media, 2), 'mediana', round(x.mediana::numeric, 2),
             'min', x.minv, 'max', x.maxv, 'suprimido', false)
           else jsonb_build_object(
             'metrica', ninho._metrica_ref(x.m), 'n', null, 'media', null, 'mediana', null,
             'min', null, 'max', null, 'suprimido', true)
           end order by x.ordem), '[]'::jsonb)
    into v_metricas
  from (
    select m, count(ri.valor_num) as n, avg(ri.valor_num) as media,
           percentile_cont(0.5) within group (order by ri.valor_num) as mediana,
           min(ri.valor_num) as minv, max(ri.valor_num) as maxv, min(q.ordem) as ordem
    from ninho.respostas r
    join ninho.respostas_itens ri on ri.resposta_id = r.id
    join ninho.perguntas q on q.id = ri.pergunta_id
    join ninho.metricas m on m.id = ri.metrica_id
    where r.coleta_id = p_coleta and ninho._metrica_numerica(m.tipo_escala) and ri.valor_num is not null
    group by m.id, m
  ) x;

  return jsonb_build_object(
    'coleta', ninho._coleta_ref(p_coleta),
    'n', v_n,
    'lugares', v_lugares,
    'adesao', round(v_n::numeric / v_lugares, 2),
    'metricas', v_metricas);
end $$;

-- Antes e depois entre duas coletas do mesmo programa.
-- Pareado: mesmo aparelho_hash nas duas coletas, excluídos os hashes repetidos dentro de uma coleta (aparelho dividido).
-- Para métrica neutra, "melhoraram" conta quem subiu e "pioraram" quem desceu; `melhora` fica null.
create function ninho.fn_antes_depois(p_owner uuid, p_coleta_antes uuid, p_coleta_depois uuid, p_metricas text[] default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_prog_a uuid;
  v_prog_d uuid;
  v_min int;
  v_pareia boolean;
  v_resultado jsonb;
begin
  v_prog_a := ninho._checar_coleta(p_owner, p_coleta_antes);
  v_prog_d := ninho._checar_coleta(p_owner, p_coleta_depois);
  if v_prog_a <> v_prog_d then
    perform ninho._erro('entrada_invalida', 'As duas coletas precisam ser do mesmo programa.');
  end if;
  if p_coleta_antes = p_coleta_depois then
    perform ninho._erro('entrada_invalida', 'Escolha duas coletas diferentes.');
  end if;
  v_min := ninho._checar_programa(p_owner, v_prog_a);

  select bool_and(pareia) into v_pareia from ninho.coletas where id in (p_coleta_antes, p_coleta_depois);

  with vals as (
    select r.coleta_id, r.aparelho_hash, ri.metrica_id, ri.valor_num, q.ordem
    from ninho.respostas r
    join ninho.respostas_itens ri on ri.resposta_id = r.id
    join ninho.perguntas q on q.id = ri.pergunta_id
    join ninho.metricas m on m.id = ri.metrica_id
    where r.coleta_id in (p_coleta_antes, p_coleta_depois)
      and ri.valor_num is not null
      and ninho._metrica_numerica(m.tipo_escala)
      and (p_metricas is null or m.chave = any(p_metricas))
  ),
  agg as (
    select metrica_id,
           count(*) filter (where coleta_id = p_coleta_antes)  as n_a,
           avg(valor_num) filter (where coleta_id = p_coleta_antes)  as media_a,
           count(*) filter (where coleta_id = p_coleta_depois) as n_d,
           avg(valor_num) filter (where coleta_id = p_coleta_depois) as media_d,
           min(ordem) filter (where coleta_id = p_coleta_depois) as ordem_d,
           min(ordem) as ordem
    from vals group by metrica_id
  ),
  unicos as (
    select coleta_id, aparelho_hash
    from ninho.respostas
    where coleta_id in (p_coleta_antes, p_coleta_depois) and aparelho_hash is not null
    group by coleta_id, aparelho_hash
    having count(*) = 1
  ),
  pares as (
    select a.metrica_id, a.valor_num as va, d.valor_num as vd
    from vals a
    join vals d on d.aparelho_hash = a.aparelho_hash and d.metrica_id = a.metrica_id
    join unicos ua on ua.coleta_id = a.coleta_id and ua.aparelho_hash = a.aparelho_hash
    join unicos ud on ud.coleta_id = d.coleta_id and ud.aparelho_hash = d.aparelho_hash
    where a.coleta_id = p_coleta_antes and d.coleta_id = p_coleta_depois
  ),
  pp as (
    select p.metrica_id, m.sentido,
           count(*) as pares,
           count(*) filter (where case when m.sentido = 'menor_melhor' then p.vd < p.va else p.vd > p.va end) as melhoraram,
           count(*) filter (where p.vd = p.va) as iguais,
           count(*) filter (where case when m.sentido = 'menor_melhor' then p.vd > p.va else p.vd < p.va end) as pioraram,
           avg(p.vd - p.va) as media_dif
    from pares p join ninho.metricas m on m.id = p.metrica_id
    group by p.metrica_id, m.sentido
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'metrica', ninho._metrica_ref(m),
           'antes', ninho._valor(agg.n_a, agg.media_a, v_min),
           'depois', ninho._valor(agg.n_d, agg.media_d, v_min),
           'variacao', case when agg.n_a >= v_min and agg.n_d >= v_min and agg.media_a <> 0
                            then round((agg.media_d - agg.media_a) / agg.media_a, 2) end,
           'melhora', case when agg.n_a >= v_min and agg.n_d >= v_min and m.sentido <> 'neutro'
                           then case when m.sentido = 'maior_melhor' then agg.media_d > agg.media_a
                                     else agg.media_d < agg.media_a end end,
           'pareado', case when v_pareia and pp.pares >= v_min and agg.n_a >= v_min and agg.n_d >= v_min
                           then jsonb_build_object(
                             'pares', pp.pares, 'melhoraram', pp.melhoraram, 'iguais', pp.iguais,
                             'pioraram', pp.pioraram, 'mediaDiferenca', round(pp.media_dif, 2)) end
         ) order by coalesce(agg.ordem_d, agg.ordem), m.chave), '[]'::jsonb)
    into v_resultado
  from agg
  join ninho.metricas m on m.id = agg.metrica_id
  left join pp on pp.metrica_id = agg.metrica_id;

  return v_resultado;
end $$;

-- Antes e depois de uma ação: coletas `pre` e `pos` mais recentes.
create function ninho.fn_antes_depois_acao(p_owner uuid, p_acao uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pre uuid;
  v_pos uuid;
begin
  perform ninho._checar_acao(p_owner, p_acao);
  v_pre := ninho._coleta_da_acao(p_acao, 'pre');
  v_pos := ninho._coleta_da_acao(p_acao, 'pos');
  if v_pre is null or v_pos is null then
    return '[]'::jsonb;
  end if;
  return ninho.fn_antes_depois(p_owner, v_pre, v_pos, null);
end $$;
