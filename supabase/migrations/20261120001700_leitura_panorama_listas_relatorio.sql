-- Panorama, listas com agregados, resultados do programa, início e pacote do relatório (spec 06).

-- Estresse agora agrupado: todas as respostas de pré contra todas as de pós, nas ações que têm as duas coletas.
create function ninho._estresse_agrupado(p_programas uuid[])
returns table (n_a bigint, media_a numeric, n_d bigint, media_d numeric, acoes bigint)
language sql stable set search_path = '' as $$
  with coletas as (
    select a.id, ninho._coleta_da_acao(a.id, 'pre') as pre, ninho._coleta_da_acao(a.id, 'pos') as pos
    from ninho.acoes a where a.programa_id = any(p_programas)
  ),
  vals as (
    select c.id, r.coleta_id = c.pre as antes, ri.valor_num
    from coletas c
    join ninho.respostas r on r.coleta_id in (c.pre, c.pos)
    join ninho.respostas_itens ri on ri.resposta_id = r.id
    join ninho.metricas m on m.id = ri.metrica_id and m.chave = 'estresse_agora'
    where c.pre is not null and c.pos is not null and ri.valor_num is not null
  )
  select count(*) filter (where antes), avg(valor_num) filter (where antes),
         count(*) filter (where not antes), avg(valor_num) filter (where not antes),
         count(distinct id) filter (where antes)
  from vals
$$;

-- Todos os objetos de um documento JSON, para contar supressões nos avisos do relatório.
create function ninho._objetos_json(p_doc jsonb)
returns setof jsonb
language sql immutable set search_path = '' as $$
  with recursive nos(v) as (
    select p_doc
    union all
    select filho.value
    from nos
    cross join lateral (
      select e.value from jsonb_each(case when jsonb_typeof(nos.v) = 'object' then nos.v else '{}'::jsonb end) e
      union all
      select a.value from jsonb_array_elements(case when jsonb_typeof(nos.v) = 'array' then nos.v else '[]'::jsonb end) a
    ) filho
  )
  select v from nos where jsonb_typeof(v) = 'object'
$$;

create function ninho.fn_panorama(p_owner uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_programas uuid[];
  v_min int;
  v_semanas jsonb;
  v_estresse jsonb;
  v_adesao jsonb;
  e record;
  v_semana_atual date := date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
begin
  select coalesce(array_agg(p.id), '{}'), coalesce(max(greatest(p.minimo_respostas, 5)), 5)
    into v_programas, v_min
  from ninho.programas p join ninho.empresas em on em.id = p.empresa_id
  where em.owner_id = p_owner;

  select jsonb_agg(jsonb_build_object('semana', to_char(s.semana, 'YYYY-MM-DD'), 'n', coalesce(cnt.n, 0)) order by s.semana)
    into v_semanas
  from (select (v_semana_atual - 7 * g)::date as semana from generate_series(0, 11) g) s
  left join (
    select date_trunc('week', r.enviada_em at time zone 'America/Sao_Paulo')::date as semana, count(*) as n
    from ninho.respostas r
    join ninho.coletas c on c.id = r.coleta_id
    join ninho.acoes a on a.id = c.acao_id
    where a.programa_id = any(v_programas)
      and r.enviada_em >= (v_semana_atual - 77)::timestamp at time zone 'America/Sao_Paulo'
    group by 1
  ) cnt on cnt.semana = s.semana;

  select * into e from ninho._estresse_agrupado(v_programas);
  v_estresse := jsonb_build_object(
    'antes', ninho._valor(e.n_a, e.media_a, v_min),
    'depois', ninho._valor(e.n_d, e.media_d, v_min),
    'variacao', case when e.n_a >= v_min and e.n_d >= v_min and e.media_a <> 0
                     then round((e.media_d - e.media_a) / e.media_a, 2) end,
    'melhora', case when e.n_a >= v_min and e.n_d >= v_min then e.media_d < e.media_a end, -- estresse_agora: menor é melhor
    'acoes', coalesce(e.acoes, 0));

  select coalesce(jsonb_agg(jsonb_build_object(
           'programaId', x.id, 'programa', x.nome, 'empresa', x.empresa,
           'adesao', case when x.lugares > 0 then round(x.respostas::numeric / x.lugares, 2) end
         ) order by x.empresa, x.nome), '[]'::jsonb)
    into v_adesao
  from (
    select p.id, p.nome, em.nome as empresa,
           sum(a.lugares) as lugares,
           sum((select count(*) from ninho.respostas r where r.coleta_id = c.id)) as respostas
    from ninho.programas p
    join ninho.empresas em on em.id = p.empresa_id
    join ninho.acoes a on a.programa_id = p.id
    join ninho.coletas c on c.acao_id = a.id
    where p.id = any(v_programas) and p.status <> 'rascunho'
    group by p.id, p.nome, em.nome
  ) x;

  return jsonb_build_object('respostasPorSemana', v_semanas, 'estresse', v_estresse, 'adesaoPorPrograma', v_adesao);
end $$;

-- Lista de empresas com os números da tabela (spec 03, `GET /empresas`).
create function ninho.fn_lista_empresas(p_owner uuid, p_busca text default null, p_limite int default 50, p_offset int default 0)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(linha order by nome, id), '[]'::jsonb)
  from (
    select em.nome, em.id, jsonb_build_object(
      'id', em.id,
      'nome', em.nome,
      'sigla', em.sigla,
      'segmento', em.segmento,
      'tamanhoTime', em.tamanho_time,
      'programaAtual', case when pa.id is not null then jsonb_build_object('id', pa.id, 'nome', pa.nome, 'status', pa.status) end,
      'acoes', jsonb_build_object(
        'total', (select count(*) from ninho.acoes a where a.programa_id = pa.id),
        'realizadas', (select count(*) from ninho.acoes a where a.programa_id = pa.id and a.inicio <= now())),
      'proximaAcao', (select jsonb_build_object('nome', a.nome, 'inicio', a.inicio)
                        from ninho.acoes a where a.programa_id = pa.id and a.inicio > now()
                        order by a.inicio limit 1),
      'adesao', (select case when sum(a.lugares) > 0
                             then round(sum((select count(*) from ninho.respostas r where r.coleta_id = c.id))::numeric / sum(a.lugares), 2) end
                   from ninho.coletas c join ninho.acoes a on a.id = c.acao_id where a.programa_id = pa.id),
      'estresseVariacao', (
        select case
          when coalesce(es.acoes, 0) = 0 then null
          when es.n_a < greatest(pa.minimo_respostas, 5) or es.n_d < greatest(pa.minimo_respostas, 5) then to_jsonb('suprimido'::text)
          when es.media_a = 0 then null
          else to_jsonb(round((es.media_d - es.media_a) / es.media_a, 2))
        end
        from ninho._estresse_agrupado(array[pa.id]) es)
    ) as linha
    from ninho.empresas em
    left join lateral (
      select p.* from ninho.programas p where p.empresa_id = em.id
      order by case p.status when 'ativo' then 0 when 'rascunho' then 1 else 2 end, p.inicio desc nulls last, p.created_at desc
      limit 1
    ) pa on true
    where em.owner_id = p_owner
      and (p_busca is null or em.nome ilike '%' || p_busca || '%' or em.sigla ilike '%' || p_busca || '%'
           or em.segmento ilike '%' || p_busca || '%')
    order by em.nome, em.id
    limit greatest(p_limite, 1) offset greatest(p_offset, 0)
  ) t
$$;

-- Diagnóstico × fechamento do programa: primeiro diagnóstico contra o último fechamento.
create function ninho._diagnostico_fechamento(p_owner uuid, p_programa uuid)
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
  -- Fechamento ainda sem respostas: não há comparação (e não é "resultado protegido").
  if v_diag is null or v_fech is null or not exists (select 1 from ninho.respostas where coleta_id = v_fech) then
    return '[]'::jsonb;
  end if;
  return ninho.fn_antes_depois(p_owner, v_diag, v_fech, null);
end $$;

-- Início do painel. As coletas abertas saem com o token; a api monta o link.
create function ninho.fn_inicio(p_owner uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_abertas jsonb;
  v_proximas jsonb;
  v_ultimo jsonb;
  v_acao record;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'token', c.token,
           'acao', jsonb_build_object('id', a.id, 'nome', a.nome),
           'empresa', jsonb_build_object('id', em.id, 'nome', em.nome),
           'momento', c.momento,
           'respostas', (select count(*) from ninho.respostas r where r.coleta_id = c.id),
           'lugares', a.lugares,
           'fechaEm', c.fecha_em
         ) order by c.fecha_em nulls last, c.created_at), '[]'::jsonb)
    into v_abertas
  from ninho.coletas c
  join ninho.acoes a on a.id = c.acao_id
  join ninho.programas p on p.id = a.programa_id
  join ninho.empresas em on em.id = p.empresa_id
  where em.owner_id = p_owner and ninho.status_coleta(c) = 'aberta';

  select coalesce(jsonb_agg(x.obj order by x.inicio), '[]'::jsonb) into v_proximas
  from (
    select a.inicio, jsonb_build_object(
             'id', a.id, 'nome', a.nome, 'tipo', a.tipo, 'formato', a.formato, 'inicio', a.inicio,
             'empresa', jsonb_build_object('id', em.id, 'nome', em.nome)) as obj
    from ninho.acoes a
    join ninho.programas p on p.id = a.programa_id
    join ninho.empresas em on em.id = p.empresa_id
    where em.owner_id = p_owner and a.inicio > now()
    order by a.inicio limit 5
  ) x;

  select a.id, a.nome, a.inicio, em.id as empresa_id, em.nome as empresa_nome into v_acao
  from ninho.acoes a
  join ninho.programas p on p.id = a.programa_id
  join ninho.empresas em on em.id = p.empresa_id
  where em.owner_id = p_owner
    and exists (select 1 from ninho.coletas c join ninho.respostas r on r.coleta_id = c.id where c.acao_id = a.id and c.momento = 'pre')
    and exists (select 1 from ninho.coletas c join ninho.respostas r on r.coleta_id = c.id where c.acao_id = a.id and c.momento = 'pos')
  order by a.inicio desc nulls last, a.created_at desc
  limit 1;

  if v_acao.id is not null then
    v_ultimo := jsonb_build_object(
      'acao', jsonb_build_object('id', v_acao.id, 'nome', v_acao.nome, 'inicio', v_acao.inicio),
      'empresa', jsonb_build_object('id', v_acao.empresa_id, 'nome', v_acao.empresa_nome),
      'antesDepois', ninho.fn_antes_depois_acao(p_owner, v_acao.id));
  end if;

  return jsonb_build_object(
    'coletasAbertas', v_abertas,
    'proximasAcoes', v_proximas,
    'ultimoResultado', v_ultimo,
    'panorama', ninho.fn_panorama(p_owner));
end $$;

-- Aba Resultados da empresa (spec 03, `GET /resultados/programas/:id`).
-- Sem p_acao, mostra a ação realizada mais recente que tem coleta.
create function ninho.fn_resultados_programa(p_owner uuid, p_programa uuid, p_acao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_min int;
  v_programa ninho.programas;
  v_acao ninho.acoes;
  v_coletas uuid[];
  v_resumo jsonb;
  v_serie jsonb;
begin
  v_min := ninho._checar_programa(p_owner, p_programa);
  select * into v_programa from ninho.programas where id = p_programa;

  if p_acao is not null then
    if ninho._checar_acao(p_owner, p_acao) <> p_programa then
      perform ninho._erro('nao_encontrado', 'Esta ação não é deste programa.');
    end if;
    select * into v_acao from ninho.acoes where id = p_acao;
  else
    select a.* into v_acao from ninho.acoes a
    where a.programa_id = p_programa and exists (select 1 from ninho.coletas c where c.acao_id = a.id)
    order by (a.inicio is not null and a.inicio <= now()) desc, a.inicio desc nulls last, a.created_at desc
    limit 1;
  end if;

  if v_acao.id is not null then
    select coalesce(array_agg(c.id order by c.created_at), '{}') into v_coletas
    from ninho.coletas c where c.acao_id = v_acao.id;

    select jsonb_build_object(
             'acao', jsonb_build_object('id', v_acao.id, 'nome', v_acao.nome, 'tipo', v_acao.tipo, 'formato', v_acao.formato,
                                        'inicio', v_acao.inicio, 'lugares', v_acao.lugares),
             'coletas', coalesce(jsonb_agg(jsonb_build_object(
                          'id', c.id, 'momento', c.momento, 'status', ninho.status_coleta(c),
                          'respostas', (select count(*) from ninho.respostas r where r.coleta_id = c.id),
                          'adesao', round((select count(*) from ninho.respostas r where r.coleta_id = c.id)::numeric / v_acao.lugares, 2)
                        ) order by c.created_at), '[]'::jsonb))
      into v_resumo
    from ninho.coletas c where c.acao_id = v_acao.id;
  else
    v_coletas := '{}';
  end if;

  if exists (select 1 from ninho.metricas where chave = 'estresse_agora') then
    v_serie := ninho.fn_serie_programa(p_owner, p_programa, 'estresse_agora');
  end if;

  return jsonb_build_object(
    'programa', jsonb_build_object('id', v_programa.id, 'nome', v_programa.nome, 'minimoRespostas', v_min),
    'acoesComColeta', (
      select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'inicio', a.inicio)
                                order by a.inicio nulls last, a.ordem, a.nome), '[]'::jsonb)
      from ninho.acoes a
      where a.programa_id = p_programa and exists (select 1 from ninho.coletas c where c.acao_id = a.id)),
    'resumoAcao', v_resumo,
    'antesDepois', case when v_acao.id is not null then ninho.fn_antes_depois_acao(p_owner, v_acao.id) else '[]'::jsonb end,
    'diagnosticoFechamento', ninho._diagnostico_fechamento(p_owner, p_programa),
    'serie', v_serie,
    'adesao', ninho.fn_adesao_programa(p_owner, p_programa),
    'praticas', ninho._praticas_coletas(p_owner, v_coletas),
    'recortes', ninho._recortes_coletas(p_owner, v_coletas),
    'falas', ninho._falas_coletas(p_owner, v_coletas));
end $$;

-- Pacote completo do relatório (spec 06). Com p_acao, ações, antes e depois, práticas, recortes e falas
-- ficam só daquela ação; adesão e séries continuam do programa.
create function ninho.fn_dados_relatorio(p_owner uuid, p_programa uuid, p_acao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_min int;
  v_acoes uuid[];
  v_coletas uuid[];
  v_empresa jsonb;
  v_programa jsonb;
  v_lista_acoes jsonb;
  v_antes_depois jsonb;
  v_diag_fech jsonb;
  v_series jsonb;
  v_praticas jsonb;
  v_recortes jsonb;
  v_falas jsonb;
  v_avisos text[] := '{}';
  v_qtd int;
  v_aviso record;
begin
  v_min := ninho._checar_programa(p_owner, p_programa);
  if p_acao is not null and ninho._checar_acao(p_owner, p_acao) <> p_programa then
    perform ninho._erro('nao_encontrado', 'Esta ação não é deste programa.');
  end if;

  select jsonb_build_object('nome', em.nome, 'segmento', em.segmento, 'tamanhoTime', em.tamanho_time),
         jsonb_build_object('id', p.id, 'nome', p.nome, 'objetivo', p.objetivo, 'inicio', p.inicio, 'fim', p.fim, 'minimoRespostas', v_min)
    into v_empresa, v_programa
  from ninho.programas p join ninho.empresas em on em.id = p.empresa_id
  where p.id = p_programa;

  select coalesce(array_agg(a.id order by a.inicio nulls last, a.ordem, a.nome), '{}') into v_acoes
  from ninho.acoes a where a.programa_id = p_programa and (p_acao is null or a.id = p_acao);

  select coalesce(array_agg(c.id order by array_position(v_acoes, c.acao_id), c.created_at), '{}') into v_coletas
  from ninho.coletas c where c.acao_id = any(v_acoes);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'nome', a.nome, 'tipo', a.tipo, 'inicio', a.inicio, 'formato', a.formato, 'lugares', a.lugares,
           'coletas', (select coalesce(jsonb_agg(jsonb_build_object(
                                'id', c.id, 'momento', c.momento,
                                'respostas', (select count(*) from ninho.respostas r where r.coleta_id = c.id))
                              order by c.created_at), '[]'::jsonb)
                       from ninho.coletas c where c.acao_id = a.id)
         ) order by array_position(v_acoes, a.id)), '[]'::jsonb)
    into v_lista_acoes
  from ninho.acoes a where a.id = any(v_acoes);

  select coalesce(jsonb_agg(jsonb_build_object('acao', a.nome, 'acaoId', a.id, 'itens', ninho.fn_antes_depois_acao(p_owner, a.id))
                            order by array_position(v_acoes, a.id)), '[]'::jsonb)
    into v_antes_depois
  from ninho.acoes a
  where a.id = any(v_acoes)
    and ninho._coleta_da_acao(a.id, 'pre') is not null and ninho._coleta_da_acao(a.id, 'pos') is not null;

  v_diag_fech := case when p_acao is null then ninho._diagnostico_fechamento(p_owner, p_programa) else '[]'::jsonb end;

  select coalesce(jsonb_agg(ninho.fn_serie_programa(p_owner, p_programa, x.chave) order by x.ordem, x.chave), '[]'::jsonb)
    into v_series
  from (
    select m.chave, min(q.ordem) as ordem
    from ninho.coletas c
    join ninho.acoes a on a.id = c.acao_id
    join ninho.perguntas q on q.versao_id = c.versao_id
    join ninho.metricas m on m.id = q.metrica_id
    where a.programa_id = p_programa and c.momento in ('pre', 'pos') and ninho._metrica_numerica(m.tipo_escala)
    group by m.chave
  ) x;

  v_praticas := ninho._praticas_coletas(p_owner, v_coletas);
  v_recortes := ninho._recortes_coletas(p_owner, v_coletas);
  v_falas := ninho._falas_coletas(p_owner, v_coletas);

  -- Avisos para quem escreve o relatório.
  select count(*) into v_qtd from jsonb_array_elements(v_recortes) x where (x.value ->> 'suprimido')::boolean;
  if v_qtd > 0 then
    v_avisos := v_avisos || format('%s %s por terem menos de %s respostas', v_qtd,
                                   case when v_qtd = 1 then 'recorte suprimido' else 'recortes suprimidos' end, v_min);
  end if;

  select count(*) into v_qtd
  from ninho._objetos_json(jsonb_build_array(v_antes_depois, v_diag_fech, v_series, v_praticas)) o
  where o -> 'suprimido' = 'true'::jsonb;
  if v_qtd > 0 then
    v_avisos := v_avisos || format('%s %s por terem menos de %s respostas', v_qtd,
                                   case when v_qtd = 1 then 'valor protegido' else 'valores protegidos' end, v_min);
  end if;

  select count(*) into v_qtd from jsonb_array_elements(v_falas) x where (x.value ->> 'suprimido')::boolean;
  if v_qtd > 0 then
    v_avisos := v_avisos || format('Falas de %s %s com menos de %s respostas não aparecem', v_qtd,
                                   case when v_qtd = 1 then 'coleta' else 'coletas' end, v_min);
  end if;

  for v_aviso in
    select x.value ->> 'acao' as acao
    from jsonb_array_elements(v_antes_depois) x
    where exists (
      select 1 from jsonb_array_elements(x.value -> 'itens') it
      where it.value -> 'pareado' = 'null'::jsonb
        and not (it.value -> 'antes' ->> 'suprimido')::boolean
        and not (it.value -> 'depois' ->> 'suprimido')::boolean)
  loop
    v_avisos := v_avisos || format('Comparação do %s não pareada', v_aviso.acao);
  end loop;

  if exists (
    select 1 from ninho._objetos_json(jsonb_build_array(v_antes_depois, v_diag_fech, v_series, v_praticas, v_recortes)) o
    where jsonb_typeof(o -> 'n') = 'number' and (o ->> 'n')::numeric <= 30
  ) then
    v_avisos := v_avisos || 'Amostras com até 30 respostas: leia os resultados como tendência'::text;
  end if;

  return jsonb_build_object(
    'empresa', v_empresa,
    'programa', v_programa,
    'acoes', v_lista_acoes,
    'adesao', (select coalesce(jsonb_agg(x.value), '[]'::jsonb)
                 from jsonb_array_elements(ninho.fn_adesao_programa(p_owner, p_programa)) x
                where p_acao is null or (x.value -> 'acao' ->> 'id')::uuid = p_acao),
    'antesDepois', v_antes_depois,
    'diagnosticoFechamento', v_diag_fech,
    'series', v_series,
    'praticas', v_praticas,
    'recortes', v_recortes,
    'falas', v_falas,
    'indicadoresExternos', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', i.nome, 'valor', i.valor, 'dataRef', i.data_ref, 'fonte', i.fonte)
                                order by i.data_ref, i.nome), '[]'::jsonb)
      from ninho.indicadores_externos i where i.programa_id = p_programa),
    'avisos', to_jsonb(v_avisos));
end $$;
