-- Panorama da empresa (aba Resultados com "Todos os programas"; spec 06 e 08) e ferramenta panorama_empresa do MCP.
-- Leitura do time, nunca de pessoas: o pareamento é por programa, então entre programas tudo é não pareado.

-- Antes e depois não pareado entre duas coletas quaisquer da mesma dona (podem ser de programas diferentes).
-- Só métricas medidas nas duas coletas.
create function ninho._antes_depois_nao_pareado(p_coleta_antes uuid, p_coleta_depois uuid, p_min int)
returns jsonb
language sql stable set search_path = '' as $$
  with agg as (
    select ri.metrica_id,
           count(ri.valor_num) filter (where r.coleta_id = p_coleta_antes) as n_a,
           avg(ri.valor_num) filter (where r.coleta_id = p_coleta_antes) as media_a,
           count(ri.valor_num) filter (where r.coleta_id = p_coleta_depois) as n_d,
           avg(ri.valor_num) filter (where r.coleta_id = p_coleta_depois) as media_d,
           min(q.ordem) as ordem
    from ninho.respostas r
    join ninho.respostas_itens ri on ri.resposta_id = r.id
    join ninho.perguntas q on q.id = ri.pergunta_id
    join ninho.metricas m on m.id = ri.metrica_id
    where r.coleta_id in (p_coleta_antes, p_coleta_depois)
      and ri.valor_num is not null and ninho._metrica_numerica(m.tipo_escala)
    group by ri.metrica_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'metrica', ninho._metrica_ref(m),
           'antes', ninho._valor(agg.n_a, agg.media_a, p_min),
           'depois', ninho._valor(agg.n_d, agg.media_d, p_min),
           'variacao', case when agg.n_a >= p_min and agg.n_d >= p_min and agg.media_a <> 0
                            then round((agg.media_d - agg.media_a) / agg.media_a, 2) end,
           'melhora', case when agg.n_a >= p_min and agg.n_d >= p_min and m.sentido <> 'neutro'
                           then case when m.sentido = 'maior_melhor' then agg.media_d > agg.media_a
                                     else agg.media_d < agg.media_a end end,
           'pareado', null
         ) order by agg.ordem, m.chave), '[]'::jsonb)
  from agg join ninho.metricas m on m.id = agg.metrica_id
  where agg.n_a > 0 and agg.n_d > 0
$$;

create function ninho._ref_coleta_empresa(p_coleta uuid)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'momento', c.momento, 'data', coalesce(a.inicio, c.abre_em, c.created_at),
    'acao', jsonb_build_object('id', a.id, 'nome', a.nome),
    'programa', jsonb_build_object('id', p.id, 'nome', p.nome))
  from ninho.coletas c join ninho.acoes a on a.id = c.acao_id join ninho.programas p on p.id = a.programa_id
  where c.id = p_coleta
$$;

-- p_metrica nula = métrica principal da empresa (ou estresse percebido agora).
create function ninho.fn_panorama_empresa(p_owner uuid, p_empresa uuid, p_metrica text default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_empresa ninho.empresas;
  v_principal text;
  m ninho.metricas;
  v_programas uuid[];
  v_min int;
  v_pontos jsonb;
  v_primeira uuid;
  v_ultima uuid;
  v_comparacao jsonb;
  v_lista jsonb;
begin
  select * into v_empresa from ninho.empresas where id = p_empresa;
  if v_empresa.id is null then
    perform ninho._erro('nao_encontrado', 'Empresa não encontrada.');
  elsif v_empresa.owner_id <> p_owner then
    perform ninho._erro('sem_permissao', 'Esta empresa não é sua.');
  end if;

  v_principal := coalesce(v_empresa.metrica_principal, 'estresse_agora');
  select * into m from ninho.metricas where chave = coalesce(p_metrica, v_principal);
  if m.id is null then
    perform ninho._erro('nao_encontrado', 'Métrica não encontrada.');
  end if;
  if not ninho._metrica_numerica(m.tipo_escala) then
    perform ninho._erro('entrada_invalida', 'O panorama só existe para métricas com média.');
  end if;

  select coalesce(array_agg(p.id order by p.inicio nulls last, p.created_at), '{}'),
         coalesce(max(greatest(p.minimo_respostas, 5)), 5)
    into v_programas, v_min
  from ninho.programas p where p.empresa_id = p_empresa;

  -- Como o time chega: média da métrica em cada coleta fechada de linha de base ou de pré, cada uma com o mínimo
  -- do seu programa. São valores de uma coleta só, sem soma entre coletas.
  select coalesce(jsonb_agg(ninho._ref_coleta_empresa(x.id) || jsonb_build_object(
           'linhaDeBase', x.momento <> 'pre',
           'valor', ninho._valor(x.n, x.media, x.minimo))
         order by x.data, x.created_at, x.momento, x.id), '[]'::jsonb)
    into v_pontos
  from (
    select c.id, c.momento, c.created_at, coalesce(a.inicio, c.abre_em, c.created_at) as data,
           greatest(p.minimo_respostas, 5) as minimo, s.n, s.media
    from ninho.coletas c
    join ninho.acoes a on a.id = c.acao_id
    join ninho.programas p on p.id = a.programa_id
    cross join lateral (
      select count(ri.valor_num) as n, avg(ri.valor_num) as media
      from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
      where r.coleta_id = c.id and ri.metrica_id = m.id
    ) s
    where p.id = any(v_programas)
      and c.momento in ('diagnostico', 'pre', 'pulso', 'fechamento', 'acompanhamento')
      and ninho.status_coleta(c) = 'fechada'
      and s.n > 0
  ) x;

  -- Primeiro diagnóstico contra a leitura de linha de base mais recente (diagnóstico, fechamento ou acompanhamento).
  select c.id into v_primeira
  from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
  where a.programa_id = any(v_programas) and c.momento = 'diagnostico' and ninho.status_coleta(c) = 'fechada'
  order by coalesce(a.inicio, c.abre_em, c.created_at), c.created_at limit 1;

  select c.id into v_ultima
  from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
  where a.programa_id = any(v_programas) and c.momento in ('diagnostico', 'fechamento', 'acompanhamento')
    and ninho.status_coleta(c) = 'fechada' and c.id is distinct from v_primeira
  order by coalesce(a.inicio, c.abre_em, c.created_at) desc, c.created_at desc limit 1;

  if v_primeira is not null and v_ultima is not null then
    v_comparacao := jsonb_build_object(
      'antes', ninho._ref_coleta_empresa(v_primeira),
      'depois', ninho._ref_coleta_empresa(v_ultima),
      'itens', ninho._antes_depois_nao_pareado(v_primeira, v_ultima, v_min));
  end if;

  -- Programas lado a lado, na métrica escolhida.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'nome', p.nome, 'status', p.status, 'inicio', p.inicio, 'fim', p.fim,
           'minimoRespostas', greatest(p.minimo_respostas, 5),
           'numeros', ninho._numeros_programas(array[p.id]),
           'efeitoMedio', (
             select ef.value from jsonb_array_elements(ninho._efeito_medio(ninho._encontros_programa(p_owner, p.id))) ef
             where ef.value -> 'metrica' ->> 'chave' = m.chave),
           'diagnosticoFechamento', (
             select jsonb_build_object(
                      'estado', df ->> 'estado',
                      'item', (select it.value from jsonb_array_elements(df -> 'itens') it
                               where it.value -> 'metrica' ->> 'chave' = m.chave))
             from ninho._diagnostico_fechamento_liberado(p_owner, p.id) df)
         ) order by p.inicio nulls last, p.created_at), '[]'::jsonb)
    into v_lista
  from ninho.programas p
  where p.id = any(v_programas) and p.status <> 'rascunho';

  return jsonb_build_object(
    'empresa', jsonb_build_object('id', v_empresa.id, 'nome', v_empresa.nome),
    'metrica', ninho._metrica_ref(m),
    'metricaPrincipal', v_principal,
    'numeros', ninho._numeros_programas(v_programas) || jsonb_build_object(
      'programas', (select jsonb_build_object(
                             'total', count(*),
                             'ativos', count(*) filter (where p.status = 'ativo'),
                             'encerrados', count(*) filter (where p.status = 'encerrado'))
                      from ninho.programas p where p.id = any(v_programas))),
    'comoOTimeChega', v_pontos,
    'comparacao', v_comparacao,
    'programas', v_lista,
    'indicadoresExternos', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'programa', jsonb_build_object('id', p.id, 'nome', p.nome),
               'nome', i.nome, 'valor', i.valor, 'dataRef', i.data_ref, 'fonte', i.fonte)
             order by i.data_ref, i.nome), '[]'::jsonb)
      from ninho.indicadores_externos i join ninho.programas p on p.id = i.programa_id
      where p.id = any(v_programas)));
end $$;
