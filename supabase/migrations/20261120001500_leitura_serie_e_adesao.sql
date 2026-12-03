-- fn_serie_programa e fn_adesao_programa (spec 06).

-- Evolução de uma métrica no programa: pré e pós de cada ação.
-- pre/pos = null quando a ação não tem aquela coleta ou ninguém respondeu a métrica nela.
create function ninho.fn_serie_programa(p_owner uuid, p_programa uuid, p_metrica text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_min int;
  m ninho.metricas;
  v_pontos jsonb;
begin
  v_min := ninho._checar_programa(p_owner, p_programa);
  select * into m from ninho.metricas where chave = p_metrica;
  if m.id is null then
    perform ninho._erro('nao_encontrado', 'Métrica não encontrada.');
  end if;
  if not ninho._metrica_numerica(m.tipo_escala) then
    perform ninho._erro('entrada_invalida', 'A evolução só existe para métricas com média.');
  end if;

  with acoes as (
    select a.*, ninho._coleta_da_acao(a.id, 'pre') as c_pre, ninho._coleta_da_acao(a.id, 'pos') as c_pos
    from ninho.acoes a where a.programa_id = p_programa
  ),
  stats as (
    select ac.id, ac.nome, ac.inicio, ac.ordem,
           (select count(ri.valor_num) from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
             where r.coleta_id = ac.c_pre and ri.metrica_id = m.id and ri.valor_num is not null) as n_pre,
           (select avg(ri.valor_num) from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
             where r.coleta_id = ac.c_pre and ri.metrica_id = m.id) as media_pre,
           (select count(ri.valor_num) from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
             where r.coleta_id = ac.c_pos and ri.metrica_id = m.id and ri.valor_num is not null) as n_pos,
           (select avg(ri.valor_num) from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
             where r.coleta_id = ac.c_pos and ri.metrica_id = m.id) as media_pos
    from acoes ac
    where ac.c_pre is not null or ac.c_pos is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'acao', jsonb_build_object('id', s.id, 'nome', s.nome),
           'inicio', s.inicio,
           'pre', case when s.n_pre > 0 then ninho._valor(s.n_pre, s.media_pre, v_min) end,
           'pos', case when s.n_pos > 0 then ninho._valor(s.n_pos, s.media_pos, v_min) end
         ) order by s.inicio nulls last, s.ordem, s.nome), '[]'::jsonb)
    into v_pontos
  from stats s
  where s.n_pre > 0 or s.n_pos > 0;

  return jsonb_build_object('metrica', ninho._metrica_ref(m), 'pontos', v_pontos);
end $$;

-- Adesão por coleta: respostas ÷ lugares da ação. Contagens não são suprimidas (spec 06).
create function ninho.fn_adesao_programa(p_owner uuid, p_programa uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_resultado jsonb;
begin
  perform ninho._checar_programa(p_owner, p_programa);

  select coalesce(jsonb_agg(jsonb_build_object(
           'coleta', x.coleta_id,
           'acao', jsonb_build_object('id', x.acao_id, 'nome', x.acao_nome, 'inicio', x.inicio),
           'momento', x.momento,
           'respostas', x.respostas,
           'lugares', x.lugares,
           'adesao', round(x.respostas::numeric / x.lugares, 2)
         ) order by x.inicio nulls last, x.ordem, x.created_at), '[]'::jsonb)
    into v_resultado
  from (
    select c.id as coleta_id, c.momento, c.created_at, a.id as acao_id, a.nome as acao_nome, a.inicio, a.ordem, a.lugares,
           (select count(*) from ninho.respostas r where r.coleta_id = c.id) as respostas
    from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
    where a.programa_id = p_programa
  ) x;

  return v_resultado;
end $$;
