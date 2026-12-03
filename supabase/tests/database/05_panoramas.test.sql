-- Panoramas e página da ação (spec 06, decisões de 21/11/2026): resultado só com coleta fechada, n = 4 protegido,
-- agregado de nível acima sem dedução por subtração (caso 8 + 4), comparação entre programas não pareada,
-- métrica principal da empresa e dona errada.
begin;
\ir fixtures.psql.inc
select plan(35);

create function pg_temp.fechar(p_coleta uuid) returns void language sql as $$
  update ninho.coletas set status_manual = 'fechada' where id = p_coleta
$$;
create function pg_temp.reabrir(p_coleta uuid) returns void language sql as $$
  update ninho.coletas set status_manual = 'aberta' where id = p_coleta
$$;
-- Outra ação no mesmo programa da ação dada.
create function pg_temp.irma(p_acao uuid, p_nome text, p_dias int) returns uuid language sql as $$
  insert into ninho.acoes (programa_id, nome, tipo, formato, lugares, inicio)
  select programa_id, p_nome, 'encontro', 'online', 20, now() - make_interval(days => p_dias) from ninho.acoes where id = p_acao
  returning id
$$;
-- Outro programa na mesma empresa da ação dada, com uma ação. Devolve a ação.
create function pg_temp.outro_programa(p_acao uuid, p_nome text) returns uuid language plpgsql as $$
declare v_prog uuid; v_acao uuid;
begin
  insert into ninho.programas (empresa_id, nome, status)
  select p.empresa_id, p_nome, 'ativo' from ninho.acoes a join ninho.programas p on p.id = a.programa_id where a.id = p_acao
  returning id into v_prog;
  insert into ninho.acoes (programa_id, nome, tipo, formato, lugares, inicio)
  values (v_prog, 'Diagnóstico ' || p_nome, 'diagnostico', 'online', 20, now() - interval '1 day') returning id into v_acao;
  return v_acao;
end $$;

-- ---------- Subtração no Início (fn_panorama / _estresse_agrupado) ----------
create temp table sub as select pg_temp.usuaria('subtracao@teste.dev') as owner;
alter table sub add column versao uuid, add column a uuid, add column b uuid,
  add column a_pre uuid, add column a_pos uuid, add column b_pre uuid, add column b_pos uuid;
update sub set versao = pg_temp.versao(owner), a = pg_temp.acao(owner);
update sub set b = pg_temp.irma(a, 'Encontro B', 2);
update sub set a_pre = pg_temp.coleta(a, versao, 'pre'), a_pos = pg_temp.coleta(a, versao, 'pos'),
               b_pre = pg_temp.coleta(b, versao, 'pre'), b_pos = pg_temp.coleta(b, versao, 'pos');
select pg_temp.responder_varias((select a_pre from sub), 8, 8);
select pg_temp.responder_varias((select a_pos from sub), 8, 4);
select pg_temp.responder_varias((select b_pre from sub), 6, 8, 20);
select pg_temp.responder_varias((select b_pos from sub), 4, 2, 20);
select pg_temp.fechar(id) from ninho.coletas where acao_id in ((select a from sub), (select b from sub));

select is((ninho.fn_panorama((select owner from sub)) -> 'estresse' -> 'depois' ->> 'n')::int, 8,
          '8 + 4: o pós com 4 fica fora do total do Início');
select is((ninho.fn_panorama((select owner from sub)) -> 'estresse' -> 'depois' ->> 'media')::numeric, 4.00,
          '8 + 4: a média do total é a do encontro visível');
select is((ninho.fn_panorama((select owner from sub)) -> 'estresse' ->> 'acoes')::int, 1, '8 + 4: só uma ação entra');

select pg_temp.reabrir((select a_pos from sub));
select is((ninho.fn_panorama((select owner from sub)) -> 'estresse' ->> 'acoes')::int, 0, 'pós reaberto: a ação sai do Início');
select is(ninho.fn_inicio((select owner from sub)) -> 'ultimoResultado' -> 'acao' ->> 'nome', 'Encontro B',
          'último resultado do Início pula a ação com pós aberto');
select pg_temp.fechar((select a_pos from sub));

-- ---------- Página da ação ----------
create temp table pa as select pg_temp.usuaria('acao@teste.dev') as owner, pg_temp.usuaria('intrusa@teste.dev') as intrusa;
alter table pa add column versao uuid, add column acao uuid, add column pre uuid, add column pos uuid, add column pulso uuid;
update pa set versao = pg_temp.versao(owner), acao = pg_temp.acao(owner);
update pa set pre = pg_temp.coleta(acao, versao, 'pre'), pos = pg_temp.coleta(acao, versao, 'pos'), pulso = pg_temp.coleta(acao, versao, 'pulso');
select pg_temp.responder_varias((select pre from pa), 6, 8);
select pg_temp.responder_varias((select pos from pa), 6, 5);
select pg_temp.responder((select pulso from pa), 'q' || i, 6, null, null, 'fala ' || i) from generate_series(1, 4) i;
select pg_temp.fechar((select pre from pa));

select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 1 -> 'resultado', 'null'::jsonb,
          'coleta aberta: sem resultado');
select is((ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 1 ->> 'respostas')::int, 6,
          'coleta aberta: a contagem aparece');
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'antesDepois' ->> 'estado', 'aguardando',
          'pós aberto: antes e depois aguardando');
select is(jsonb_array_length(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'antesDepois' -> 'itens'), 0,
          'pós aberto: nenhum antes e depois');

select pg_temp.fechar((select pos from pa));
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'antesDepois' ->> 'estado', 'pronto',
          'pré e pós fechados: antes e depois pronto');
select is((ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 1 -> 'resultado' -> 'metricas' -> 0 ->> 'media')::numeric,
          5.00, 'coleta fechada com 6: média aparece');

select pg_temp.fechar((select pulso from pa));
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 2 -> 'resultado' -> 'metricas' -> 0 -> 'suprimido',
          'true'::jsonb, 'coleta fechada com 4: métrica protegida');
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 2 -> 'resultado' -> 'metricas' -> 0 -> 'n',
          'null'::jsonb, 'coleta fechada com 4: n escondido');
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 2 -> 'resultado' -> 'falas' -> 'suprimido',
          'true'::jsonb, 'coleta fechada com 4: falas protegidas');
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 2 -> 'resultado' -> 'praticas' -> 0 -> 'suprimido',
          'true'::jsonb, 'coleta fechada com 4: práticas protegidas');

select pg_temp.reabrir((select pos from pa));
select is(ninho.fn_resultados_acao((select owner from pa), (select acao from pa)) -> 'coletas' -> 1 -> 'resultado', 'null'::jsonb,
          'coleta reaberta: o resultado some');
select pg_temp.fechar((select pos from pa));

select throws_ok(format('select ninho.fn_resultados_acao(%L, %L)', (select intrusa from pa), (select acao from pa)),
                 'P0001', 'ninho:sem_permissao', 'outra dona não lê a ação');

-- ---------- Panorama do programa ----------
-- Encontro 1: 8 → 4 (−50%). Encontro 2: pós com 4 (variação protegida). Encontro 3: pós aberto.
create temp table pp as select pg_temp.usuaria('programa@teste.dev') as owner;
alter table pp add column versao uuid, add column e1 uuid, add column e2 uuid, add column e3 uuid, add column diag uuid, add column fech uuid;
update pp set versao = pg_temp.versao(owner), e1 = pg_temp.acao(owner);
update pp set e2 = pg_temp.irma(e1, 'Encontro 2', 0), e3 = pg_temp.irma(e1, 'Encontro 3', -1);
select pg_temp.responder_varias(pg_temp.coleta((select e1 from pp), (select versao from pp), 'pre'), 6, 8);
select pg_temp.responder_varias(pg_temp.coleta((select e1 from pp), (select versao from pp), 'pos'), 6, 4);
select pg_temp.responder_varias(pg_temp.coleta((select e2 from pp), (select versao from pp), 'pre'), 6, 8);
select pg_temp.responder_varias(pg_temp.coleta((select e2 from pp), (select versao from pp), 'pos'), 4, 1);
select pg_temp.responder_varias(pg_temp.coleta((select e3 from pp), (select versao from pp), 'pre'), 6, 8);
select pg_temp.responder_varias(pg_temp.coleta((select e3 from pp), (select versao from pp), 'pos'), 6, 6);
select pg_temp.fechar(c.id) from ninho.coletas c
where c.acao_id in ((select e1 from pp), (select e2 from pp)) or (c.acao_id = (select e3 from pp) and c.momento = 'pre');

create temp view pan_prog as
  select ninho.fn_panorama_programa((select owner from pp), (select programa_id from ninho.acoes where id = (select e1 from pp))) as d;

select is(jsonb_array_length((select d from pan_prog) -> 'encontros'), 3, 'três encontros com pré e pós');
select is((select d from pan_prog) -> 'encontros' -> 2 -> 'liberado', 'false'::jsonb, 'encontro com pós aberto não é liberado');
select is((select d from pan_prog) -> 'encontros' -> 2 -> 'metricas', '[]'::jsonb, 'encontro com pós aberto: sem antes e depois');
select is(((select d from pan_prog) -> 'efeitoMedio' -> 0 ->> 'variacao')::numeric, -0.50, 'efeito médio só com a variação visível');
select is(((select d from pan_prog) -> 'efeitoMedio' -> 0 ->> 'acoes')::int, 1, 'efeito médio: um encontro entrou');
select is(((select d from pan_prog) -> 'efeitoMedio' -> 0 ->> 'total')::int, 2, 'efeito médio: de dois liberados');
select is((select d from pan_prog) -> 'diagnosticoFechamento' ->> 'estado', 'sem_diagnostico', 'sem diagnóstico');

update pp set diag = pg_temp.coleta(e1, versao, 'diagnostico'), fech = pg_temp.coleta(e3, versao, 'fechamento');
select pg_temp.responder_varias((select diag from pp), 6, 8);
select pg_temp.responder_varias((select fech from pp), 6, 5);
select pg_temp.fechar((select diag from pp));
select is((select d from pan_prog) -> 'diagnosticoFechamento' ->> 'estado', 'aguardando', 'fechamento aberto: aguardando');
select pg_temp.fechar((select fech from pp));
select is(((select d from pan_prog) -> 'diagnosticoFechamento' -> 'itens' -> 0 -> 'pareado' ->> 'pares')::int, 6,
          'diagnóstico × fechamento do mesmo programa é pareado');

-- ---------- Panorama da empresa ----------
-- Programa 1: diagnóstico com 6 (estresse 8) e pulso com 4. Programa 2: diagnóstico com 6 (estresse 6).
create temp table pe as select pg_temp.usuaria('empresa@teste.dev') as owner;
alter table pe add column versao uuid, add column a1 uuid, add column a2 uuid, add column empresa uuid, add column aberta uuid;
update pe set versao = pg_temp.versao(owner), a1 = pg_temp.acao(owner);
update pe set a2 = pg_temp.outro_programa(a1, 'Programa 2'),
              empresa = (select p.empresa_id from ninho.acoes a join ninho.programas p on p.id = a.programa_id where a.id = a1);
update ninho.acoes set inicio = now() - interval '60 days' where id = (select a1 from pe);
update ninho.programas set status = 'encerrado' where id = (select programa_id from ninho.acoes where id = (select a1 from pe));
select pg_temp.responder_varias(pg_temp.coleta((select a1 from pe), (select versao from pe), 'diagnostico'), 6, 8);
select pg_temp.responder_varias(pg_temp.coleta((select a1 from pe), (select versao from pe), 'pulso'), 4, 7);
select pg_temp.responder_varias(pg_temp.coleta((select a2 from pe), (select versao from pe), 'diagnostico'), 6, 6);
select pg_temp.fechar(c.id) from ninho.coletas c where c.acao_id in ((select a1 from pe), (select a2 from pe));
update pe set aberta = pg_temp.coleta(a2, versao, 'acompanhamento');
select pg_temp.responder_varias((select aberta from pe), 6, 3);

create temp view pan_emp as select ninho.fn_panorama_empresa((select owner from pe), (select empresa from pe)) as d;

select is(jsonb_array_length((select d from pan_emp) -> 'comoOTimeChega'), 3, 'três coletas fechadas na linha do tempo');
select is((select d from pan_emp) -> 'comoOTimeChega' -> 1 -> 'valor' -> 'suprimido', 'true'::jsonb, 'pulso com 4: protegido');
select is((select d from pan_emp) -> 'comoOTimeChega' -> 1 -> 'valor' -> 'n', 'null'::jsonb, 'pulso com 4: n escondido');
select is((select d from pan_emp) -> 'comparacao' -> 'itens' -> 0 -> 'pareado', 'null'::jsonb, 'entre programas: não pareado');
select is(((select d from pan_emp) -> 'comparacao' -> 'itens' -> 0 ->> 'variacao')::numeric, -0.25, 'entre programas: (6 − 8) / 8');
select is(jsonb_array_length((select d from pan_emp) -> 'programas'), 2, 'dois programas lado a lado');

update ninho.empresas set metrica_principal = 'tensao_corpo_agora' where id = (select empresa from pe);
select is((select d from pan_emp) -> 'metrica' ->> 'chave', 'tensao_corpo_agora', 'métrica principal da empresa vale por padrão');
select throws_ok(format('update ninho.empresas set metrica_principal = %L where id = %L', 'praticas_semana', (select empresa from pe)),
                 'P0001', 'ninho:entrada_invalida', 'métrica principal de categoria é recusada');
select throws_ok(format('select ninho.fn_panorama_empresa(%L, %L)', (select owner from sub), (select empresa from pe)),
                 'P0001', 'ninho:sem_permissao', 'outra dona não lê o panorama da empresa');

select * from finish();
rollback;
