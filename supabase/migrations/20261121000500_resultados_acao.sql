-- Página da ação (spec 06 e 08): cada coleta com o seu resultado depois de fechada, e o antes e depois
-- quando pré e pós estão fechados. Com a coleta aberta, só a contagem de respostas.

create function ninho.fn_resultados_acao(p_owner uuid, p_acao uuid)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_min int;
  v_pre uuid;
  v_pos uuid;
  v_antes_depois jsonb := '[]'::jsonb;
  v_estado text := 'sem_pre_e_pos';
  v_coletas jsonb;
begin
  v_min := ninho._checar_programa(p_owner, ninho._checar_acao(p_owner, p_acao));

  v_pre := ninho._coleta_da_acao(p_acao, 'pre');
  v_pos := ninho._coleta_da_acao(p_acao, 'pos');
  if v_pre is not null and v_pos is not null then
    if ninho._coleta_fechada(v_pre) and ninho._coleta_fechada(v_pos) then
      v_antes_depois := ninho.fn_antes_depois(p_owner, v_pre, v_pos, null);
      v_estado := 'pronto';
    else
      v_estado := 'aguardando';
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id,
           'momento', x.momento,
           'status', x.status,
           'respostas', x.respostas,
           'lugares', x.lugares,
           'adesao', round(x.respostas::numeric / x.lugares, 2),
           'resultado', case when x.status = 'fechada' then jsonb_build_object(
               'metricas', ninho.fn_resumo_coleta(p_owner, x.id) -> 'metricas',
               'praticas', ninho._praticas_coletas(p_owner, array[x.id]),
               'recortes', ninho._recortes_coletas(p_owner, array[x.id]),
               'falas', ninho._falas_coletas(p_owner, array[x.id]) -> 0)
             end
         ) order by x.created_at, x.momento, x.id), '[]'::jsonb)
    into v_coletas
  from (
    select c.id, c.momento, c.created_at, ninho.status_coleta(c) as status, a.lugares,
           (select count(*) from ninho.respostas r where r.coleta_id = c.id) as respostas
    from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
    where c.acao_id = p_acao
  ) x;

  return jsonb_build_object(
    'minimoRespostas', v_min,
    'antesDepois', jsonb_build_object('estado', v_estado, 'itens', v_antes_depois),
    'coletas', v_coletas);
end $$;
