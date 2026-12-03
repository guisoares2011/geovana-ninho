-- Resultado só depois de fechar a coleta (decisão de 21/11/2026, spec 06).
-- Com a coleta aberta, comparar a média antes e depois de uma resposta nova revelaria o que aquela pessoa marcou.

create function ninho._coleta_fechada(p_coleta uuid)
returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select ninho.status_coleta(c) = 'fechada' from ninho.coletas c where c.id = p_coleta), false)
$$;

-- Quantas respostas de uma métrica há numa coleta.
create function ninho._n_metrica(p_coleta uuid, p_metrica uuid)
returns bigint
language sql stable set search_path = '' as $$
  select count(ri.valor_num)
  from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
  where r.coleta_id = p_coleta and ri.metrica_id = p_metrica
$$;
