-- Status mostrado da coleta: vem da janela, a menos que haja status manual (spec 02).
create function ninho.status_coleta(c ninho.coletas) returns ninho.status_coleta
language sql stable set search_path = '' as $$
  select coalesce(
    c.status_manual,
    case
      when c.abre_em is not null and now() < c.abre_em then 'agendada'
      when c.fecha_em is not null and now() >= c.fecha_em then 'fechada'
      when c.abre_em is null then 'agendada'
      else 'aberta'
    end::ninho.status_coleta)
$$;
