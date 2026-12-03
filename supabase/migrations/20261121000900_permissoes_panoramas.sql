-- Repete o bloco de permissões depois das funções novas dos panoramas (ver 20261120002000_permissoes_finais.sql).
-- Funções novas nascem executáveis por public; aqui só a service role continua podendo chamá-las.
revoke all on all functions in schema ninho from public, anon, authenticated;
grant execute on all functions in schema ninho to service_role;
