-- Reaplica as permissões depois de todas as tabelas e funções existirem (spec 02, "RLS e permissões").
-- Deve continuar sendo a última migração de permissões: novas migrações que criem objetos repetem este bloco.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'ninho' loop
    execute format('alter table ninho.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on schema ninho from public, anon, authenticated;
revoke all on all tables in schema ninho from public, anon, authenticated;
revoke all on all sequences in schema ninho from public, anon, authenticated;
revoke all on all functions in schema ninho from public, anon, authenticated;

grant usage on schema ninho to service_role;
grant all on all tables in schema ninho to service_role;
grant execute on all functions in schema ninho to service_role;
