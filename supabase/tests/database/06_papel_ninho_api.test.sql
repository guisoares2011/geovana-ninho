-- Papel `ninho_api` do backend na Vercel (migração 20261203000100): só o schema ninho, só as operações do backend,
-- e as leituras continuam passando pela regra do mínimo (n = 4 protegido, n = 5 aparece).
begin;
\ir fixtures.psql.inc
select plan(20);

-- O papel em si.
select ok(exists (select 1 from pg_roles where rolname = 'ninho_api'), 'papel ninho_api existe');
select ok((select not rolsuper and not rolbypassrls and not rolcreaterole and not rolcreatedb from pg_roles where rolname = 'ninho_api'),
          'ninho_api não é superusuário nem ignora RLS');
select ok(not pg_has_role('ninho_api', 'service_role', 'member') and not pg_has_role('ninho_api', 'postgres', 'member'),
          'ninho_api não herda service_role nem postgres');

-- Fora do schema ninho: nada.
select ok(not has_table_privilege('ninho_api', 'auth.users', 'select'), 'ninho_api não lê auth.users');
select ok(not has_schema_privilege('ninho_api', 'auth', 'usage'), 'ninho_api não usa o schema auth');
select ok(not has_schema_privilege('ninho_api', 'storage', 'usage'), 'ninho_api não usa o schema storage');
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege('ninho_api', c.oid, 'select,insert,update,delete')),
  0, 'ninho_api não alcança tabelas do schema public (Sabiá)');

-- Dentro do schema ninho: só o que o backend faz.
select ok(has_table_privilege('ninho_api', 'ninho.empresas', 'select,insert,update'), 'cadastros: lê, cria e edita');
select ok(not has_table_privilege('ninho_api', 'ninho.empresas', 'delete'), 'cadastros: não apaga');
select ok(not has_table_privilege('ninho_api', 'ninho.respostas', 'insert,update,delete'), 'respostas: não grava direto');
select ok(not has_table_privilege('ninho_api', 'ninho.limite_envios', 'select,insert,update,delete'), 'limite_envios: sem acesso direto');
select ok(has_table_privilege('ninho_api', 'ninho.auditoria', 'insert') and not has_table_privilege('ninho_api', 'ninho.auditoria', 'select,update,delete'),
          'auditoria: só recebe registros');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'ninho' and not has_function_privilege('ninho_api', p.oid, 'execute')),
  0, 'ninho_api executa todas as funções do ninho');

-- Uso real com o papel: escreve cadastro, registra resposta pela função e lê pela regra do mínimo.
create temp table ctx as select pg_temp.usuaria('api@teste.dev') as owner;
alter table ctx add column versao uuid, add column acao uuid, add column c4 uuid, add column c5 uuid;
update ctx set versao = pg_temp.versao(owner), acao = pg_temp.acao(owner);
update ctx set c4 = pg_temp.coleta(acao, versao, 'pulso'), c5 = pg_temp.coleta(acao, versao, 'pulso');
grant select on ctx to ninho_api;
-- No Supabase o `postgres` não é superusuário: precisa ser membro para assumir o papel (desfeito no rollback).
grant ninho_api to postgres;

set local role ninho_api;

select lives_ok($$ update ninho.empresas set nome = 'Empresa Renomeada' where owner_id = (select owner from ctx) $$,
                'ninho_api edita a empresa');
select lives_ok($$ insert into ninho.auditoria (ator, acao, alvo) values ('geovana', 'teste.papel', null) $$,
                'ninho_api grava auditoria');
select throws_ok($$ select count(*) from ninho.limite_envios $$, '42501', null, 'ninho_api não lê limite_envios');
select throws_ok($$ select count(*) from auth.users $$, '42501', null, 'ninho_api não lê auth.users');

select pg_temp.responder_varias((select c4 from ctx), 4, 6);
select pg_temp.responder_varias((select c5 from ctx), 5, 4, 10);

select is(ninho.fn_resumo_coleta((select owner from ctx), (select c4 from ctx)) -> 'metricas' -> 0 -> 'suprimido', 'true'::jsonb,
          'ninho_api, n = 4: métrica suprimida');
select is(ninho.fn_resumo_coleta((select owner from ctx), (select c4 from ctx)) -> 'metricas' -> 0 -> 'media', 'null'::jsonb,
          'ninho_api, n = 4: média escondida');
select is((ninho.fn_resumo_coleta((select owner from ctx), (select c5 from ctx)) -> 'metricas' -> 0 ->> 'media')::numeric, 4.00,
          'ninho_api, n = 5: média aparece');

reset role;

select * from finish();
rollback;
