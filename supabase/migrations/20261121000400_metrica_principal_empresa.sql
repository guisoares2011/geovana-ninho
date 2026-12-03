-- Métrica principal de cada empresa interagente (decisão de 21/11/2026): cada empresa tem uma dor específica.
-- Nula = estresse percebido agora. Pode descer para o programa depois.

alter table ninho.empresas
  add column metrica_principal text references ninho.metricas (chave) on update cascade on delete set null;

-- Só métrica com média: o panorama desenha a evolução dela.
create function ninho._conferir_metrica_principal()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.metrica_principal is not null and not exists (
    select 1 from ninho.metricas m
    where m.chave = new.metrica_principal and ninho._metrica_numerica(m.tipo_escala)
  ) then
    perform ninho._erro('entrada_invalida', 'A métrica principal precisa ter média (escala, Likert, sim/não ou número).');
  end if;
  return new;
end $$;

create trigger empresas_metrica_principal
before insert or update of metrica_principal on ninho.empresas
for each row execute function ninho._conferir_metrica_principal();
