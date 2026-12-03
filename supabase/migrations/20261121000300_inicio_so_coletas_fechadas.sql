-- "Último resultado" do Início só com pré e pós fechados (decisão de 21/11/2026).
-- Igual à versão anterior, mudando apenas a escolha da ação.

create or replace function ninho.fn_inicio(p_owner uuid)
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
    and ninho._coleta_fechada(ninho._coleta_da_acao(a.id, 'pre'))
    and ninho._coleta_fechada(ninho._coleta_da_acao(a.id, 'pos'))
    and exists (select 1 from ninho.respostas r where r.coleta_id = ninho._coleta_da_acao(a.id, 'pre'))
    and exists (select 1 from ninho.respostas r where r.coleta_id = ninho._coleta_da_acao(a.id, 'pos'))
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
