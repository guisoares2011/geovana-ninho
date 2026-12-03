-- RLS ligado em todas as tabelas, sem nenhuma policy: anon e authenticated não leem nem escrevem nada.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'ninho' loop
    execute format('alter table ninho.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on all tables in schema ninho from public, anon, authenticated;
revoke all on all sequences in schema ninho from public, anon, authenticated;
revoke all on all functions in schema ninho from public, anon, authenticated;

grant usage on schema ninho to service_role;
grant all on all tables in schema ninho to service_role;
grant execute on all functions in schema ninho to service_role;

alter default privileges in schema ninho grant all on tables to service_role;
alter default privileges in schema ninho grant execute on functions to service_role;
