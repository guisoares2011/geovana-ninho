-- Nenhuma tabela ou função do schema ninho é acessível por anon ou authenticated (spec 10, M1).
begin;
\ir fixtures.psql.inc
select plan(9);

select ok(not has_schema_privilege('anon', 'ninho', 'usage'), 'anon não usa o schema ninho');
select ok(not has_schema_privilege('authenticated', 'ninho', 'usage'), 'authenticated não usa o schema ninho');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'ninho' and c.relkind in ('r', 'p', 'v', 'm')
      and (has_table_privilege('anon', c.oid, 'select,insert,update,delete')
        or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete'))),
  0, 'nenhuma tabela com privilégio para anon ou authenticated');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'ninho'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'nenhuma função executável por anon ou authenticated');

select is(
  (select count(*)::int from pg_tables where schemaname = 'ninho' and not rowsecurity),
  0, 'RLS ligado em todas as tabelas');

select is(
  (select count(*)::int from pg_policies where schemaname = 'ninho' and roles <> array['ninho_api']::name[]),
  0, 'nenhuma policy além da do ninho_api (anon e authenticated não entram)');

set local role anon;
select throws_ok('select count(*) from ninho.respostas', '42501', null, 'anon recebe permissão negada em respostas');
select throws_ok('select ninho.fn_coleta_publica(''abcdefghjk'')', '42501', null, 'anon não chama funções do ninho');
reset role;

select ok(has_function_privilege('service_role', 'ninho.fn_dados_relatorio(uuid, uuid, uuid)', 'execute'),
          'service_role executa as funções de leitura');

select * from finish();
rollback;
