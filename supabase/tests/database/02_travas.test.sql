-- Versão publicada imutável, coleta só com versão publicada, métrica travada e mínimo nunca abaixo de 5.
begin;
\ir fixtures.psql.inc
select plan(12);

create temp table ctx as select pg_temp.usuaria('trava@teste.dev') as owner;
alter table ctx add column versao uuid, add column acao uuid, add column rascunho uuid, add column coleta uuid;
update ctx set versao = pg_temp.versao(owner), acao = pg_temp.acao(owner);

select throws_ok(
  format('insert into ninho.perguntas (versao_id, ordem, texto, tipo) values (%L, 9, ''Nova'', ''sim_nao'')', (select versao from ctx)),
  'P0001', 'ninho:conflito', 'versão publicada não aceita pergunta nova');
select throws_ok(
  format('update ninho.perguntas set texto = ''Outro'' where versao_id = %L', (select versao from ctx)),
  'P0001', 'ninho:conflito', 'pergunta publicada não muda');
select throws_ok(
  format('delete from ninho.perguntas where versao_id = %L', (select versao from ctx)),
  'P0001', 'ninho:conflito', 'pergunta publicada não é apagada');
select throws_ok(
  format('update ninho.formulario_versoes set publicada_em = null where id = %L', (select versao from ctx)),
  'P0001', 'ninho:conflito', 'versão publicada não volta a rascunho');

-- Rascunho não serve para coleta.
insert into ninho.formulario_versoes (formulario_id, numero)
select formulario_id, 2 from ninho.formulario_versoes where id = (select versao from ctx);
update ctx set rascunho = (
  select v.id from ninho.formulario_versoes v
  where v.numero = 2 and v.formulario_id = (select formulario_id from ninho.formulario_versoes where id = (select versao from ctx)));
select throws_ok(
  format('insert into ninho.coletas (acao_id, versao_id, momento, consentimento_texto) values (%L, %L, ''pre'', ''termo'')',
         (select acao from ctx), (select rascunho from ctx)),
  'P0001', 'ninho:conflito', 'coleta não usa rascunho');
select lives_ok(
  format('insert into ninho.perguntas (versao_id, ordem, texto, tipo) values (%L, 1, ''Nova'', ''sim_nao'')', (select rascunho from ctx)),
  'rascunho aceita perguntas');

-- Métrica trava na primeira resposta (métrica própria do teste, sem resposta anterior).
insert into ninho.metricas (chave, nome, tipo_escala, minimo, maximo, sentido, dominio)
values ('teste_trava', 'Teste de trava', 'escala_0_10', 0, 10, 'menor_melhor', 'teste');
create temp table tv as select gen_random_uuid() as form, gen_random_uuid() as versao;
insert into ninho.formularios (id, owner_id, nome) select form, (select owner from ctx), 'Form trava' from tv;
insert into ninho.formulario_versoes (id, formulario_id, numero) select versao, form, 1 from tv;
insert into ninho.perguntas (versao_id, ordem, texto, tipo, metrica_id)
select versao, 1, 'Teste', 'escala_0_10', (select id from ninho.metricas where chave = 'teste_trava') from tv;
update ninho.formulario_versoes set publicada_em = now() where id = (select versao from tv);
update ctx set coleta = pg_temp.coleta(acao, (select versao from tv), 'pre');

select ok(not (select travada from ninho.metricas where chave = 'teste_trava'), 'métrica começa destravada');
select ninho.fn_registrar_resposta((select token from ninho.coletas where id = (select coleta from ctx)), null, 10,
  jsonb_build_array(jsonb_build_object('perguntaId', (select id from ninho.perguntas where versao_id = (select versao from tv)), 'valorNum', 5)));
select ok((select travada from ninho.metricas where chave = 'teste_trava'), 'primeira resposta trava a métrica');
select throws_ok(
  'update ninho.metricas set sentido = ''maior_melhor'' where chave = ''teste_trava''',
  'P0001', 'ninho:conflito', 'métrica travada não muda sentido');
select lives_ok(
  'update ninho.metricas set nome = ''Teste de trava renomeada'' where chave = ''teste_trava''',
  'métrica travada aceita novo nome');

select throws_ok(
  format('update ninho.programas set minimo_respostas = 4 where id = (select programa_id from ninho.acoes where id = %L)', (select acao from ctx)),
  '23514', null, 'mínimo de respostas nunca abaixo de 5');

select matches((select token from ninho.coletas where id = (select coleta from ctx)),
  '^[23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ]{10}$', 'token com 10 caracteres sem ambíguos');

select * from finish();
rollback;
