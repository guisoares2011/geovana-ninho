-- Retenção (spec 09): respostas brutas por `configuracoes.retencao_meses` (padrão 36) a partir de enviada_em.
-- Antes de apagar, os agregados por coleta e métrica vão para `agregados_arquivados`.
create table ninho.agregados_arquivados (
  id            uuid primary key default gen_random_uuid(),
  coleta_id     uuid not null references ninho.coletas(id) on delete cascade,
  metrica_id    uuid references ninho.metricas(id),  -- null = linha com o total de respostas da coleta
  n             int not null,
  media         numeric,
  mediana       numeric,
  minimo        numeric,
  maximo        numeric,
  arquivado_em  timestamptz not null default now()
);
create unique index agregados_arquivados_unico on ninho.agregados_arquivados (coleta_id, coalesce(metrica_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table ninho.agregados_arquivados enable row level security;

-- Arquiva e apaga as respostas de coletas cuja última resposta passou do prazo. Devolve quantas coletas.
create function ninho.fn_arquivar_respostas_vencidas()
returns int
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  v_qtd int := 0;
begin
  for c in
    select co.id
    from ninho.coletas co
    join ninho.acoes a on a.id = co.acao_id
    join ninho.programas p on p.id = a.programa_id
    join ninho.empresas em on em.id = p.empresa_id
    left join ninho.configuracoes cfg on cfg.owner_id = em.owner_id
    where exists (select 1 from ninho.respostas r where r.coleta_id = co.id)
      and (select max(r.enviada_em) from ninho.respostas r where r.coleta_id = co.id)
          < now() - make_interval(months => coalesce(cfg.retencao_meses, 36))
  loop
    insert into ninho.agregados_arquivados (coleta_id, metrica_id, n)
    select c.id, null, count(*) from ninho.respostas r where r.coleta_id = c.id
    on conflict do nothing;

    insert into ninho.agregados_arquivados (coleta_id, metrica_id, n, media, mediana, minimo, maximo)
    select c.id, ri.metrica_id, count(ri.valor_num), avg(ri.valor_num),
           percentile_cont(0.5) within group (order by ri.valor_num), min(ri.valor_num), max(ri.valor_num)
    from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
    where r.coleta_id = c.id and ri.metrica_id is not null and ri.valor_num is not null
    group by ri.metrica_id
    on conflict do nothing;

    delete from ninho.respostas where coleta_id = c.id;
    v_qtd := v_qtd + 1;
  end loop;

  if v_qtd > 0 then
    insert into ninho.auditoria (ator, acao, extra) values ('sistema', 'retencao.arquivar', jsonb_build_object('coletas', v_qtd));
  end if;
  return v_qtd;
end $$;

-- Job mensal com pg_cron, quando a extensão estiver disponível (no Supabase está; habilite em Database › Extensions).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('ninho-retencao', '0 6 1 * *', 'select ninho.fn_arquivar_respostas_vencidas()');
exception when others then
  raise notice 'pg_cron indisponível: agende ninho.fn_arquivar_respostas_vencidas() por fora (%).', sqlerrm;
end $$;
