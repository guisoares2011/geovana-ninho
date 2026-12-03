-- Regras 4 e 5 do CLAUDE.md, aplicadas no banco (spec 02, "Gatilhos").

-- Versão publicada não volta a rascunho, não muda de número nem de formulário, e não é apagada.
create function ninho.proteger_versao_publicada() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.publicada_em is not null then
      perform ninho._erro('conflito', 'Versão publicada não pode ser apagada.');
    end if;
    return old;
  end if;
  if old.publicada_em is not null and (
       new.publicada_em is distinct from old.publicada_em
       or new.numero <> old.numero
       or new.formulario_id <> old.formulario_id) then
    perform ninho._erro('conflito', 'Versão publicada é imutável. Crie uma nova versão.');
  end if;
  return new;
end $$;

create trigger proteger_versao_publicada
before update or delete on ninho.formulario_versoes
for each row execute function ninho.proteger_versao_publicada();

-- Perguntas de versão publicada não aceitam insert, update nem delete.
create function ninho.proteger_perguntas_publicadas() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_versoes uuid[];
begin
  v_versoes := case tg_op
    when 'INSERT' then array[new.versao_id]
    when 'DELETE' then array[old.versao_id]
    else array[old.versao_id, new.versao_id]
  end;
  if exists (select 1 from ninho.formulario_versoes v where v.id = any(v_versoes) and v.publicada_em is not null) then
    perform ninho._erro('conflito', 'Perguntas de versão publicada não mudam. Edite o rascunho.');
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;

create trigger proteger_perguntas_publicadas
before insert or update or delete on ninho.perguntas
for each row execute function ninho.proteger_perguntas_publicadas();

-- Coleta só usa versão publicada.
create function ninho.coleta_usa_versao_publicada() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from ninho.formulario_versoes v where v.id = new.versao_id and v.publicada_em is not null
  ) then
    perform ninho._erro('conflito', 'A coleta precisa usar uma versão publicada do formulário.');
  end if;
  return new;
end $$;

create trigger coleta_usa_versao_publicada
before insert or update of versao_id on ninho.coletas
for each row execute function ninho.coleta_usa_versao_publicada();

-- respostas_itens.metrica_id é sempre copiado da pergunta, nunca vem de fora.
create function ninho.copiar_metrica_da_pergunta() returns trigger
language plpgsql set search_path = '' as $$
begin
  select p.metrica_id into new.metrica_id from ninho.perguntas p where p.id = new.pergunta_id;
  return new;
end $$;

create trigger copiar_metrica_da_pergunta
before insert or update of pergunta_id, metrica_id on ninho.respostas_itens
for each row execute function ninho.copiar_metrica_da_pergunta();

-- A primeira resposta com a métrica trava a métrica.
create function ninho.travar_metrica() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.metrica_id is not null then
    update ninho.metricas set travada = true where id = new.metrica_id and not travada;
  end if;
  return null;
end $$;

create trigger travar_metrica
after insert on ninho.respostas_itens
for each row execute function ninho.travar_metrica();

-- Métrica travada não muda tipo, mínimo, máximo, sentido, opções nem chave. Para mudar, cria-se outra.
create function ninho.proteger_metrica_travada() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.travada then
      perform ninho._erro('conflito', 'Métrica com respostas não pode ser apagada.');
    end if;
    return old;
  end if;
  if old.travada and not new.travada then
    perform ninho._erro('conflito', 'Métrica travada não destrava.');
  end if;
  if old.travada and (
       new.tipo_escala <> old.tipo_escala
       or new.minimo is distinct from old.minimo
       or new.maximo is distinct from old.maximo
       or new.sentido <> old.sentido
       or new.opcoes is distinct from old.opcoes
       or new.chave <> old.chave) then
    perform ninho._erro('conflito', 'Métrica já usada não muda escala nem sentido. Crie outra métrica.');
  end if;
  return new;
end $$;

create trigger proteger_metrica_travada
before update or delete on ninho.metricas
for each row execute function ninho.proteger_metrica_travada();
