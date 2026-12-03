-- Funções de leitura com a regra do mínimo: n = 4, 5 e 6; pareamento com 4 e 5 pares; hash repetido;
-- recorte com grupo pequeno; dono errado (spec 06 e 10).
begin;
\ir fixtures.psql.inc
select plan(28);

create temp table ctx as select pg_temp.usuaria('leitura@teste.dev') as owner, pg_temp.usuaria('outra@teste.dev') as intrusa;
alter table ctx add column versao uuid, add column acao uuid, add column c4 uuid, add column c5 uuid, add column c6 uuid;
update ctx set versao = pg_temp.versao(owner), acao = pg_temp.acao(owner);
update ctx set c4 = pg_temp.coleta(acao, versao, 'pulso'), c5 = pg_temp.coleta(acao, versao, 'pulso'), c6 = pg_temp.coleta(acao, versao, 'pulso');

-- n = 4: tudo protegido, inclusive o n.
select pg_temp.responder((select c4 from ctx), 'q' || i, 6, null, array['respiracao'], 'fala ' || i) from generate_series(1, 4) i;
select is(ninho.fn_resumo_coleta((select owner from ctx), (select c4 from ctx)) -> 'metricas' -> 0 -> 'suprimido', 'true'::jsonb, 'n = 4: métrica suprimida');
select is(ninho.fn_resumo_coleta((select owner from ctx), (select c4 from ctx)) -> 'metricas' -> 0 -> 'n', 'null'::jsonb, 'n = 4: n escondido');
select is(ninho.fn_resumo_coleta((select owner from ctx), (select c4 from ctx)) -> 'metricas' -> 0 -> 'media', 'null'::jsonb, 'n = 4: média escondida');
select is((ninho.fn_resumo_coleta((select owner from ctx), (select c4 from ctx)) ->> 'n')::int, 4, 'n = 4: contagem de respostas aparece (adesão)');
select is(ninho.fn_falas((select owner from ctx), (select c4 from ctx)), '{"suprimido": true, "falas": []}'::jsonb, 'n = 4: falas protegidas');
select is(ninho.fn_categorias((select owner from ctx), (select c4 from ctx), 'praticas_semana') -> 'suprimido', 'true'::jsonb, 'n = 4: categorias protegidas');

-- n = 5: aparece.
select pg_temp.responder_varias((select c5 from ctx), 5, 4);
select is(ninho.fn_resumo_coleta((select owner from ctx), (select c5 from ctx)) -> 'metricas' -> 0 -> 'suprimido', 'false'::jsonb, 'n = 5: aparece');
select is((ninho.fn_resumo_coleta((select owner from ctx), (select c5 from ctx)) -> 'metricas' -> 0 ->> 'n')::int, 5, 'n = 5: n = 5');
select is((ninho.fn_resumo_coleta((select owner from ctx), (select c5 from ctx)) -> 'metricas' -> 0 ->> 'media')::numeric, 4.00, 'n = 5: média 4');
select is(ninho.fn_falas((select owner from ctx), (select c5 from ctx)) -> 'suprimido', 'false'::jsonb, 'n = 5: falas liberadas');

-- n = 6: média de 3,3,3,6,6,6 = 4,5.
select pg_temp.responder_varias((select c6 from ctx), 3, 3, 1);
select pg_temp.responder_varias((select c6 from ctx), 3, 6, 4);
select is((ninho.fn_resumo_coleta((select owner from ctx), (select c6 from ctx)) -> 'metricas' -> 0 ->> 'media')::numeric, 4.50, 'n = 6: média 4,5');
select is((ninho.fn_resumo_coleta((select owner from ctx), (select c6 from ctx)) -> 'metricas' -> 0 ->> 'mediana')::numeric, 4.50, 'n = 6: mediana 4,5');

-- Mínimo do programa maior que 5 vale.
update ninho.programas set minimo_respostas = 6 where id = (select programa_id from ninho.acoes where id = (select acao from ctx));
select is(ninho.fn_resumo_coleta((select owner from ctx), (select c5 from ctx)) -> 'metricas' -> 0 -> 'suprimido', 'true'::jsonb, 'mínimo 6: n = 5 some');
update ninho.programas set minimo_respostas = 5 where id = (select programa_id from ninho.acoes where id = (select acao from ctx));

-- Antes e depois com 4 pares: não pareado.
create temp table ad as select pg_temp.acao((select owner from ctx)) as acao;
alter table ad add column pre uuid, add column pos uuid;
update ad set pre = pg_temp.coleta(acao, (select versao from ctx), 'pre'), pos = pg_temp.coleta(acao, (select versao from ctx), 'pos');
select pg_temp.responder_varias((select pre from ad), 6, 8, 1);          -- p1..p6, estresse 8
select pg_temp.responder_varias((select pos from ad), 4, 5, 1);          -- p1..p4, estresse 5 (4 pares)
select pg_temp.responder_varias((select pos from ad), 2, 5, 50);         -- p50, p51 sem par
select is(ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 -> 'pareado', 'null'::jsonb, '4 pares: não pareado');
select is((ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 ->> 'variacao')::numeric, -0.38, 'variação (5 − 8) / 8 = −38%');
select is(ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 -> 'melhora', 'true'::jsonb, 'menor é melhor: queda é melhora');

-- Quinto par: pareado.
select pg_temp.responder((select pos from ad), 'p5', 6);
select is((ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 -> 'pareado' ->> 'pares')::int, 5, '5 pares: pareado');
select is((ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 -> 'pareado' ->> 'melhoraram')::int, 5, 'todos melhoraram');
select is((ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 -> 'pareado' ->> 'mediaDiferenca')::numeric, -2.80, 'média das diferenças −2,8');

-- Aparelho dividido: p1 responde duas vezes no pós e sai do pareamento (sobram 4 pares).
select pg_temp.responder((select pos from ad), 'p1', 5);
select is(ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad)) -> 0 -> 'pareado', 'null'::jsonb, 'hash repetido sai do pareamento');

-- Lado com n = 4 deixa a variação nula.
create temp table ad2 as select pg_temp.acao((select owner from ctx)) as acao;
alter table ad2 add column pre uuid, add column pos uuid;
update ad2 set pre = pg_temp.coleta(acao, (select versao from ctx), 'pre'), pos = pg_temp.coleta(acao, (select versao from ctx), 'pos');
select pg_temp.responder_varias((select pre from ad2), 4, 8);
select pg_temp.responder_varias((select pos from ad2), 6, 5);
select is(ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad2)) -> 0 -> 'antes' -> 'suprimido', 'true'::jsonb, 'antes com 4: protegido');
select is(ninho.fn_antes_depois_acao((select owner from ctx), (select acao from ad2)) -> 0 -> 'variacao', 'null'::jsonb, 'antes com 4: sem variação');

-- Recortes.
create temp table rc as select pg_temp.coleta((select acao from ctx), (select versao from ctx), 'pulso') as c;
select pg_temp.responder((select c from rc), 'r' || i, 5, 'a') from generate_series(1, 5) i;
select pg_temp.responder((select c from rc), 'r' || i, 7, 'b') from generate_series(6, 8) i;
select is(ninho.fn_recorte((select owner from ctx), (select c from rc), 'estresse_agora', pg_temp.pergunta((select c from rc), 2)) -> 'suprimido',
          'true'::jsonb, 'grupo com 3: recorte inteiro some');
select is(jsonb_array_length(ninho.fn_recorte((select owner from ctx), (select c from rc), 'estresse_agora', pg_temp.pergunta((select c from rc), 2)) -> 'grupos'),
          0, 'grupo com 3: nenhum grupo aparece');
select pg_temp.responder((select c from rc), 'r' || i, 7, 'b') from generate_series(9, 10) i;
select is(ninho.fn_recorte((select owner from ctx), (select c from rc), 'estresse_agora', pg_temp.pergunta((select c from rc), 2)) -> 'grupos',
          '[{"n": 5, "media": 5.00, "rotulo": "Área A"}, {"n": 5, "media": 7.00, "rotulo": "Área B"}]'::jsonb, 'grupos com 5 e 5: aparecem');
select pg_temp.responder((select c from rc), 'r11', 9);
select is(ninho.fn_recorte((select owner from ctx), (select c from rc), 'estresse_agora', pg_temp.pergunta((select c from rc), 2)) -> 'suprimido',
          'true'::jsonb, '"Não informado" com 1 pessoa também protege o recorte');

-- Dono errado.
select throws_ok(format('select ninho.fn_resumo_coleta(%L, %L)', (select intrusa from ctx), (select c5 from ctx)),
                 'P0001', 'ninho:sem_permissao', 'outra dona não lê a coleta');
select throws_ok(format('select ninho.fn_dados_relatorio(%L, (select programa_id from ninho.acoes where id = %L))', (select intrusa from ctx), (select acao from ctx)),
                 'P0001', 'ninho:sem_permissao', 'outra dona não lê o relatório');

select * from finish();
rollback;
