-- Estresse agrupado (Início e lista de empresas) sem dedução por subtração (spec 06, "Agregados de nível acima").
-- Antes, o total somava todas as respostas de pré e pós. Com um encontro de 8 respostas visível e outro de 4
-- protegido, a média do encontro de 4 saía por conta a partir do total. Agora só entram as ações em que pré e pós
-- estão fechados e cada um passa no mínimo sozinho, ou seja, o total só junta partes que já aparecem.

create or replace function ninho._estresse_agrupado(p_programas uuid[])
returns table (n_a bigint, media_a numeric, n_d bigint, media_d numeric, acoes bigint)
language sql stable set search_path = '' as $$
  with m as (
    select id from ninho.metricas where chave = 'estresse_agora'
  ),
  coletas as (
    select a.id, ninho._coleta_da_acao(a.id, 'pre') as pre, ninho._coleta_da_acao(a.id, 'pos') as pos,
           greatest(p.minimo_respostas, 5) as minimo
    from ninho.acoes a join ninho.programas p on p.id = a.programa_id
    where a.programa_id = any(p_programas)
  ),
  liberadas as (
    select c.id, c.pre, c.pos
    from coletas c cross join m
    where c.pre is not null and c.pos is not null
      and ninho._coleta_fechada(c.pre) and ninho._coleta_fechada(c.pos)
      and ninho._n_metrica(c.pre, m.id) >= c.minimo
      and ninho._n_metrica(c.pos, m.id) >= c.minimo
  ),
  vals as (
    select c.id, r.coleta_id = c.pre as antes, ri.valor_num
    from liberadas c
    cross join m
    join ninho.respostas r on r.coleta_id in (c.pre, c.pos)
    join ninho.respostas_itens ri on ri.resposta_id = r.id and ri.metrica_id = m.id
    where ri.valor_num is not null
  )
  select count(*) filter (where antes), avg(valor_num) filter (where antes),
         count(*) filter (where not antes), avg(valor_num) filter (where not antes),
         count(distinct id) filter (where antes)
  from vals
$$;
