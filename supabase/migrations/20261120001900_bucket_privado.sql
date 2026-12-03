-- Bucket privado para logos das empresas (spec 01). Sem policies: só a service role acessa.
insert into storage.buckets (id, name, public)
values ('ninho', 'ninho', false)
on conflict (id) do nothing;
