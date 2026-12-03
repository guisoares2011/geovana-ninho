-- Schema `ninho` e tipos (spec 02). Só a service role, usada pelas Edge Functions, entra no schema.
create extension if not exists pgcrypto with schema extensions;

create schema if not exists ninho;
revoke all on schema ninho from public, anon, authenticated;

-- Sem USAGE no schema, anon e authenticated não alcançam nada aqui. As permissões de tabelas e funções
-- são revogadas de novo, uma a uma, na migração de permissões finais.

create type ninho.status_programa as enum ('rascunho', 'ativo', 'encerrado');
create type ninho.tipo_acao       as enum ('encontro', 'vivencia', 'palestra', 'oficina', 'diagnostico', 'pratica');
create type ninho.formato_acao    as enum ('online', 'presencial', 'hibrido');
create type ninho.momento         as enum ('diagnostico', 'pre', 'pos', 'pulso', 'fechamento', 'acompanhamento');
create type ninho.status_coleta   as enum ('agendada', 'aberta', 'fechada');
create type ninho.tipo_escala     as enum ('escala_0_10', 'likert_1_5', 'sim_nao', 'numero', 'categoria');
create type ninho.sentido         as enum ('maior_melhor', 'menor_melhor', 'neutro');
create type ninho.tipo_pergunta   as enum ('escala_0_10', 'likert_1_5', 'sim_nao', 'escolha_unica', 'multipla_escolha', 'numero', 'texto_livre');

create function ninho.tocar_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Erros de regra saem como 'ninho:<codigo>' com a mensagem pública no DETAIL.
-- As Edge Functions traduzem o código para o HTTP da spec 03 e nunca repassam outra mensagem do banco.
create function ninho._erro(p_codigo text, p_mensagem text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception 'ninho:%', p_codigo using detail = p_mensagem;
end $$;
