-- Panorama do programa (aba Resultados com um programa escolhido; spec 06 e 08). Substitui fn_resultados_programa:
-- o detalhe de uma ação passou para a página da ação (decisão de 21/11/2026, opção A).

create function ninho.fn_panorama_programa(p_owner uuid, p_programa uuid)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_min int;
  v_programa ninho.programas;
  v_metrica text;
  v_encontros jsonb;
  v_fechadas uuid[];
begin
  v_min := ninho._checar_programa(p_owner, p_programa);
  select * into v_programa from ninho.programas where id = p_programa;
  select coalesce(em.metrica_principal, 'estresse_agora') into v_metrica
  from ninho.empresas em where em.id = v_programa.empresa_id;

  v_encontros := ninho._encontros_programa(p_owner, p_programa);

  select coalesce(array_agg(c.id order by a.inicio nulls last, a.ordem, a.nome, c.created_at), '{}') into v_fechadas
  from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
  where a.programa_id = p_programa and ninho.status_coleta(c) = 'fechada';

  return jsonb_build_object(
    'programa', jsonb_build_object(
      'id', v_programa.id, 'nome', v_programa.nome, 'status', v_programa.status,
      'inicio', v_programa.inicio, 'fim', v_programa.fim, 'minimoRespostas', v_min),
    'metricaPrincipal', v_metrica,
    'numeros', ninho._numeros_programas(array[p_programa]),
    'diagnosticoFechamento', ninho._diagnostico_fechamento_liberado(p_owner, p_programa),
    'encontros', v_encontros,
    'efeitoMedio', ninho._efeito_medio(v_encontros),
    'adesao', ninho.fn_adesao_programa(p_owner, p_programa),
    'praticas', ninho._praticas_coletas(p_owner, v_fechadas),
    'falas', ninho._falas_coletas(p_owner, v_fechadas));
end $$;

drop function ninho.fn_resultados_programa(uuid, uuid, uuid);
