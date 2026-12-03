-- Peças comuns dos testes. Incluído no começo de cada arquivo de teste com \ir (cada arquivo roda numa sessão própria).
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

create function pg_temp.usuaria(p_email text) returns uuid language sql as $$
  insert into auth.users (id, email, aud, role) values (gen_random_uuid(), p_email, 'authenticated', 'authenticated') returning id
$$;

-- Empresa + programa + ação (20 lugares). Devolve a ação.
create function pg_temp.acao(p_owner uuid, p_minimo int default 5) returns uuid language plpgsql as $$
declare v_emp uuid; v_prog uuid; v_acao uuid;
begin
  insert into ninho.empresas (owner_id, nome) values (p_owner, 'Empresa Teste') returning id into v_emp;
  insert into ninho.programas (empresa_id, nome, minimo_respostas) values (v_emp, 'Programa Teste', p_minimo) returning id into v_prog;
  insert into ninho.acoes (programa_id, nome, tipo, formato, lugares, inicio) values (v_prog, 'Encontro Teste', 'encontro', 'online', 20, now() - interval '1 day')
  returning id into v_acao;
  return v_acao;
end $$;

-- Formulário publicado com: 1 estresse (0–10, mapeado), 2 área (demográfica a/b), 3 práticas (múltipla, mapeada), 4 recado (texto, opcional).
create function pg_temp.versao(p_owner uuid) returns uuid language plpgsql as $$
declare v_form uuid; v_versao uuid;
begin
  insert into ninho.formularios (owner_id, nome) values (p_owner, 'Form Teste') returning id into v_form;
  insert into ninho.formulario_versoes (formulario_id, numero) values (v_form, 1) returning id into v_versao;
  insert into ninho.perguntas (versao_id, ordem, texto, tipo, metrica_id)
    select v_versao, 1, 'Estresse agora', 'escala_0_10', id from ninho.metricas where chave = 'estresse_agora';
  insert into ninho.perguntas (versao_id, ordem, texto, tipo, demografica, obrigatoria, opcoes)
    values (v_versao, 2, 'Área', 'escolha_unica', true, false,
            '{"itens": [{"valor": "a", "rotulo": "Área A"}, {"valor": "b", "rotulo": "Área B"}]}');
  insert into ninho.perguntas (versao_id, ordem, texto, tipo, metrica_id, obrigatoria, opcoes)
    select v_versao, 3, 'Práticas', 'multipla_escolha', id, false, jsonb_build_object('itens', opcoes)
    from ninho.metricas where chave = 'praticas_semana';
  insert into ninho.perguntas (versao_id, ordem, texto, tipo, obrigatoria) values (v_versao, 4, 'Recado', 'texto_livre', false);
  update ninho.formulario_versoes set publicada_em = now() where id = v_versao;
  return v_versao;
end $$;

create function pg_temp.coleta(p_acao uuid, p_versao uuid, p_momento ninho.momento) returns uuid language sql as $$
  insert into ninho.coletas (acao_id, versao_id, momento, abre_em, consentimento_texto)
  values (p_acao, p_versao, p_momento, now() - interval '1 hour', 'Termo de teste com texto suficiente.')
  returning id
$$;

create function pg_temp.pergunta(p_coleta uuid, p_ordem int) returns uuid language sql as $$
  select q.id from ninho.perguntas q join ninho.coletas c on c.versao_id = q.versao_id where c.id = p_coleta and q.ordem = p_ordem
$$;

-- Envia uma resposta pela função real. p_pessoa vira um UUID fixo (o "aparelho").
create function pg_temp.responder(p_coleta uuid, p_pessoa text, p_estresse int,
                                  p_area text default null, p_praticas text[] default null, p_texto text default null)
returns void language plpgsql as $$
declare v_itens jsonb := '[]';
begin
  v_itens := v_itens || jsonb_build_object('perguntaId', pg_temp.pergunta(p_coleta, 1), 'valorNum', p_estresse);
  if p_area is not null then
    v_itens := v_itens || jsonb_build_object('perguntaId', pg_temp.pergunta(p_coleta, 2), 'valorOpcoes', jsonb_build_array(p_area));
  end if;
  if p_praticas is not null then
    v_itens := v_itens || jsonb_build_object('perguntaId', pg_temp.pergunta(p_coleta, 3), 'valorOpcoes', to_jsonb(p_praticas));
  end if;
  if p_texto is not null then
    v_itens := v_itens || jsonb_build_object('perguntaId', pg_temp.pergunta(p_coleta, 4), 'valorTexto', p_texto);
  end if;
  perform ninho.fn_registrar_resposta(
    (select token from ninho.coletas where id = p_coleta), md5(p_pessoa)::uuid, 30, v_itens);
end $$;

-- n respostas com estresse fixo, pessoas p<inicio>..p<inicio+n-1>.
create function pg_temp.responder_varias(p_coleta uuid, p_n int, p_estresse int, p_inicio int default 1) returns void language plpgsql as $$
begin
  for i in p_inicio..p_inicio + p_n - 1 loop
    perform pg_temp.responder(p_coleta, 'p' || i, p_estresse);
  end loop;
end $$;
