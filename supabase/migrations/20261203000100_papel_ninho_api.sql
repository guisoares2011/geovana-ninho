-- Papel do backend na Vercel (decisão de 03/12/2026, spec 02 "RLS e permissões").
-- A Vercel Function conecta como `ninho_api`, não como `postgres` nem `service_role`: se a connection string vazar,
-- ela só alcança o schema `ninho`, com as mesmas operações que o backend já faz. Nada em `auth`, `public`,
-- `storage` nem nas tabelas do Sabiá.
--
-- O papel nasce sem login. A senha é definida fora das migrações:
--   produção: alter role ninho_api with login password '<senha forte>';   (docs/RUNBOOK.md §2)
--   local:    seed.dev.sql

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'ninho_api') then
    create role ninho_api nologin noinherit nocreatedb nocreaterole;
  end if;
end $$;

grant usage on schema ninho to ninho_api;
-- Valores padrão de algumas colunas usam extensions.gen_random_bytes (pgcrypto).
grant usage on schema extensions to ninho_api;

-- Cadastros, formulários e configurações: o painel lê, cria e edita.
grant select, insert, update on
  ninho.empresas, ninho.programas, ninho.acoes, ninho.metricas,
  ninho.formularios, ninho.formulario_versoes, ninho.perguntas,
  ninho.coletas, ninho.indicadores_externos, ninho.configuracoes
to ninho_api;
-- Rascunho de formulário troca as perguntas inteiras.
grant delete on ninho.perguntas to ninho_api;

-- Respostas só entram por ninho.fn_registrar_resposta (security definer); o backend apenas lê.
grant select on ninho.respostas, ninho.respostas_itens, ninho.agregados_arquivados to ninho_api;

-- Auditoria só recebe registros.
grant insert on ninho.auditoria to ninho_api;

-- ninho.limite_envios fica de fora: só ninho.fn_registrar_envio (security definer) mexe nela.

grant usage, select on all sequences in schema ninho to ninho_api;
grant execute on all functions in schema ninho to ninho_api;
alter default privileges in schema ninho grant execute on functions to ninho_api;

-- RLS continua ligado em todas as tabelas. A única policy de cada tabela é a do `ninho_api`;
-- o que ele pode fazer em cada uma é limitado pelos grants acima.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'ninho' loop
    execute format('drop policy if exists ninho_api on ninho.%I', t.tablename);
    execute format('create policy ninho_api on ninho.%I for all to ninho_api using (true) with check (true)', t.tablename);
  end loop;
end $$;
