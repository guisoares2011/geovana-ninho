-- DADOS FICTÍCIOS para desenvolvimento local (spec 10). Números próximos aos do canvas, sem relação com pessoas reais.
-- Login local: geovana@ninho.local / ninho-dev-123
-- Roda depois do seed.sql (catálogo e modelos). Não vai para produção: `supabase db push` não aplica seeds.

do $$
declare
  v_uid constant uuid := '11111111-1111-4111-8111-111111111111';
begin
  if exists (select 1 from auth.users where id = v_uid) then
    return;
  end if;
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', 'geovana@ninho.local',
    extensions.crypt('ninho-dev-123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"nome":"Geovana Grassmann"}', now(), now(),
    '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text,
          jsonb_build_object('sub', v_uid::text, 'email', 'geovana@ninho.local', 'email_verified', true),
          'email', now(), now(), now());
end $$;

-- Copia a última versão publicada de um modelo para um formulário da Geovana e publica. Devolve a versão.
create function pg_temp.copiar_modelo(p_owner uuid, p_modelo text, p_nome text, p_extra jsonb default '[]')
returns uuid language plpgsql as $$
declare
  v_form uuid;
  v_versao uuid;
  v_origem uuid;
  v_ordem int;
  q jsonb;
begin
  select v.id into v_origem
  from ninho.formularios f join ninho.formulario_versoes v on v.formulario_id = f.id
  where f.modelo and f.owner_id is null and f.nome = p_modelo and v.publicada_em is not null
  order by v.numero desc limit 1;

  insert into ninho.formularios (owner_id, nome, momento_padrao)
  select p_owner, p_nome, momento_padrao from ninho.formularios where id = (select formulario_id from ninho.formulario_versoes where id = v_origem)
  returning id into v_form;
  insert into ninho.formulario_versoes (formulario_id, numero) values (v_form, 1) returning id into v_versao;

  insert into ninho.perguntas (versao_id, ordem, secao, texto, ajuda, tipo, opcoes, obrigatoria, metrica_id, demografica)
  select v_versao, ordem, secao, texto, ajuda, tipo, opcoes, obrigatoria, metrica_id, demografica
  from ninho.perguntas where versao_id = v_origem;

  select coalesce(max(ordem), 0) into v_ordem from ninho.perguntas where versao_id = v_versao;
  for q in select value from jsonb_array_elements(p_extra) loop
    v_ordem := v_ordem + 1;
    insert into ninho.perguntas (versao_id, ordem, texto, tipo, opcoes, obrigatoria, demografica)
    values (v_versao, v_ordem, q ->> 'texto', (q ->> 'tipo')::ninho.tipo_pergunta, q -> 'opcoes', false, coalesce((q ->> 'demografica')::boolean, false));
  end loop;

  update ninho.formulario_versoes set publicada_em = now() - interval '30 days' where id = v_versao;
  return v_versao;
end $$;

create function pg_temp.nova_coleta(p_acao uuid, p_versao uuid, p_momento ninho.momento)
returns uuid language sql as $$
  insert into ninho.coletas (acao_id, versao_id, momento, abre_em, consentimento_texto)
  values (p_acao, p_versao, p_momento, now() - interval '1 day',
          'Suas respostas são anônimas. Não pedimos nome, e-mail nem telefone. Ninguém da empresa vê respostas individuais: os resultados aparecem somados, sempre com pelo menos 5 pessoas. Este aparelho guarda um código aleatório para juntar suas respostas de antes e depois, sem saber quem você é. Participar é voluntário e você pode parar a qualquer momento.')
  returning id
$$;

-- Responde pela função real. p_valores: {"<chave da métrica>": número ou [opções], "_texto": "...", "_demo": "<valor>"}.
-- A "pessoa" vira um UUID fixo por programa, como o navegador faria.
create function pg_temp.responder(p_coleta uuid, p_programa text, p_pessoa int, p_valores jsonb)
returns void language plpgsql as $$
declare
  v_token text;
  v_itens jsonb;
begin
  select token into v_token from ninho.coletas where id = p_coleta;
  select coalesce(jsonb_agg(item), '[]') into v_itens
  from (
    select case
      when q.demografica and p_valores ? '_demo' then jsonb_build_object('perguntaId', q.id, 'valorOpcoes', jsonb_build_array(p_valores ->> '_demo'))
      when q.tipo = 'texto_livre' and p_valores ? '_texto' then jsonb_build_object('perguntaId', q.id, 'valorTexto', p_valores ->> '_texto')
      when m.chave is not null and jsonb_typeof(p_valores -> m.chave) = 'number' then jsonb_build_object('perguntaId', q.id, 'valorNum', p_valores -> m.chave)
      when m.chave is not null and jsonb_typeof(p_valores -> m.chave) = 'array' then jsonb_build_object('perguntaId', q.id, 'valorOpcoes', p_valores -> m.chave)
    end as item
    from ninho.coletas c
    join ninho.perguntas q on q.versao_id = c.versao_id
    left join ninho.metricas m on m.id = q.metrica_id
    where c.id = p_coleta
  ) x where item is not null;

  perform ninho.fn_registrar_resposta(v_token, md5(p_programa || ':' || p_pessoa)::uuid, 40 + (p_pessoa * 7) % 50, v_itens);
end $$;

-- Coloca a coleta no passado: janela de 2 horas a partir de p_quando e envios espalhados nela.
create function pg_temp.encerrar(p_coleta uuid, p_quando timestamptz)
returns void language sql as $$
  update ninho.respostas r set enviada_em = p_quando + make_interval(mins => x.rn::int)
  from (select id, row_number() over (order by id) as rn from ninho.respostas where coleta_id = p_coleta) x
  where r.id = x.id;
  update ninho.coletas set abre_em = p_quando - interval '10 minutes', fecha_em = p_quando + interval '2 hours' where id = p_coleta;
$$;

do $$
declare
  v_uid constant uuid := '11111111-1111-4111-8111-111111111111';
  v_hex uuid; v_fuse uuid;
  v_rf uuid; v_sc uuid;
  v_diag uuid; v_nutrir uuid; v_regular uuid; v_habitar uuid; v_integracao uuid; v_enc1 uuid; v_enc2 uuid;
  v_pre uuid; v_pos uuid; v_diag_v uuid; v_fech uuid;
  v_rh uuid; v_rh_diag uuid; v_rh_e1 uuid; v_rh_e2 uuid; v_rh_fech uuid;
  c uuid;
  i int;
  estresse_pre int[] := array[7, 8, 6, 9, 7, 6, 8, 7, 5, 8, 6, 7];
  tensao_pre   int[] := array[6, 7, 5, 8, 6, 6, 7, 6, 4, 7, 5, 6];
  pos_pessoas  int[] := array[1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14];
  estresse_pos int[] := array[4, 5, 4, 6, 3, 4, 5, 5, 4, 5, 3];
  tensao_pos   int[] := array[3, 4, 3, 5, 3, 3, 4, 4, 3, 4, 2];
  praticas     jsonb := '[["respiracao"], ["respiracao","meditacao"], ["aromaterapia"], ["respiracao"], ["meditacao"], ["respiracao","aromaterapia"], [], ["respiracao"], ["outra"], ["respiracao","meditacao"], ["aromaterapia"]]';
  falas        text[] := array['Consegui parar antes de dormir.', 'A respiração quadrada ajudou na reunião de segunda.', null,
                               'Gostei de ter um tempo só para mim no meio do dia.', null, 'Quero mais encontros assim.', null,
                               'Senti o ombro mais solto.', null, null, 'Vou usar o óleo na mesa.'];
  modelos_trabalho text[] := array['remoto', 'presencial', 'hibrido'];
begin
  if exists (select 1 from ninho.empresas where owner_id = v_uid) then
    return;
  end if;

  insert into ninho.configuracoes (owner_id, consentimento_padrao)
  values (v_uid, 'Suas respostas são anônimas. Não pedimos nome, e-mail nem telefone. Ninguém da empresa vê respostas individuais: os resultados aparecem somados, sempre com pelo menos 5 pessoas. Este aparelho guarda um código aleatório para juntar suas respostas de antes e depois, sem saber quem você é. Participar é voluntário e você pode parar a qualquer momento.');

  insert into ninho.empresas (owner_id, nome, sigla, segmento, cidade, tamanho_time, modelo_trabalho, observacoes)
  values (v_uid, 'Hexagon', 'HEX', 'Esporte', 'Florianópolis', 15, 'híbrido', 'Dados fictícios de desenvolvimento.')
  returning id into v_hex;
  insert into ninho.empresas (owner_id, nome, sigla, segmento, cidade, tamanho_time, modelo_trabalho, observacoes)
  values (v_uid, 'fuse', 'FUS', 'Tecnologia', 'São Paulo', 12, 'remoto', 'Dados fictícios de desenvolvimento.')
  returning id into v_fuse;

  insert into ninho.programas (empresa_id, nome, objetivo, inicio, fim, status)
  values (v_hex, 'Rotina Fluida', 'Reduzir o estresse percebido e criar pausas na rotina do time.', '2026-11-05', '2026-12-07', 'ativo')
  returning id into v_rf;
  insert into ninho.programas (empresa_id, nome, objetivo, inicio, fim, status)
  values (v_fuse, 'Sustentabilidade Cognitiva', 'Foco e energia sustentáveis ao longo do trimestre.', '2026-11-10', '2027-01-20', 'ativo')
  returning id into v_sc;

  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_rf, 'Diagnóstico Rotina Fluida', 'diagnostico', 'online', '2026-11-05 10:00-03', 15, 15, 1) returning id into v_diag;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, tema, ordem)
  values (v_rf, 'Encontro Nutrir', 'encontro', 'online', '2026-11-12 11:30-03', 60, 15, 'Alimentação e pausas', 2) returning id into v_nutrir;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_rf, 'Encontro Regular', 'encontro', 'online', '2026-11-19 11:30-03', 60, 15, 3) returning id into v_regular;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, tema, ordem)
  values (v_rf, 'Encontro Habitar', 'encontro', 'online', '2026-12-01 11:30-03', 60, 15, 'O corpo no espaço de trabalho', 4) returning id into v_habitar;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, local, ordem)
  values (v_rf, 'Vivência Integração', 'vivencia', 'presencial', '2026-12-07 09:00-03', 240, 15, 'Sede da Hexagon', 5) returning id into v_integracao;

  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_sc, 'Encontro 1', 'encontro', 'online', '2026-11-13 15:00-03', 60, 12, 1) returning id into v_enc1;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_sc, 'Encontro 2', 'encontro', 'online', '2026-11-27 15:00-03', 60, 12, 2) returning id into v_enc2;

  v_pre := pg_temp.copiar_modelo(v_uid, 'Pré-encontro', 'Pré-encontro');
  v_pos := pg_temp.copiar_modelo(v_uid, 'Pós-encontro', 'Pós-encontro');
  v_diag_v := pg_temp.copiar_modelo(v_uid, 'Diagnóstico', 'Diagnóstico Hexagon',
    '[{"texto": "Qual é o seu modelo de trabalho?", "tipo": "escolha_unica", "demografica": true,
       "opcoes": {"itens": [{"valor": "remoto", "rotulo": "Remoto"}, {"valor": "presencial", "rotulo": "Presencial"}, {"valor": "hibrido", "rotulo": "Híbrido"}]}}]');
  v_fech := pg_temp.copiar_modelo(v_uid, 'Fechamento', 'Fechamento Vivência Integração');

  -- Diagnóstico: 13 respostas; recorte por modelo de trabalho com grupos 7, 4 e 2 (fica protegido).
  c := pg_temp.nova_coleta(v_diag, v_diag_v, 'diagnostico');
  for i in 1..13 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object(
      'estresse_agora', 6 + i % 4, 'foco_semana', 4 + i % 4, 'interrupcoes_semana', 3 + i % 3, 'pressao_prazos', 3 + i % 3,
      'sono_semana', 4 + i % 3, 'desligar_trabalho', 3 + i % 4, 'energia_fim_dia', 3 + i % 4,
      '_demo', case when i <= 7 then 'remoto' when i <= 11 then 'hibrido' else 'presencial' end,
      '_texto', case i % 4 when 0 then 'Reuniões em sequência sem pausa.' when 1 then 'Prazos curtos na entrega do mês.' end));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-05 10:00-03');

  -- Encontro Nutrir: 12 no pré, 11 no pós, 9 pares.
  c := pg_temp.nova_coleta(v_nutrir, v_pre, 'pre');
  for i in 1..12 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', estresse_pre[i], 'tensao_corpo_agora', tensao_pre[i]));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-12 11:30-03');
  c := pg_temp.nova_coleta(v_nutrir, v_pos, 'pos');
  for i in 1..11 loop
    perform pg_temp.responder(c, 'hexagon', pos_pessoas[i], jsonb_strip_nulls(jsonb_build_object(
      'estresse_agora', estresse_pos[i], 'tensao_corpo_agora', tensao_pos[i],
      'praticas_semana', case when jsonb_array_length(praticas -> (i - 1)) > 0 then praticas -> (i - 1) end,
      '_texto', falas[i])));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-12 12:35-03');

  -- Encontro Regular: 4 no pré (protegido) e 6 no pós.
  c := pg_temp.nova_coleta(v_regular, v_pre, 'pre');
  for i in 1..4 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', 5 + i % 4, 'tensao_corpo_agora', 4 + i % 4));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-19 11:30-03');
  c := pg_temp.nova_coleta(v_regular, v_pos, 'pos');
  for i in 1..6 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', 3 + i % 3, 'tensao_corpo_agora', 2 + i % 3));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-19 12:35-03');

  -- Vivência Integração: fechamento agendado para o dia.
  insert into ninho.coletas (acao_id, versao_id, momento, abre_em, fecha_em, consentimento_texto, limite_respostas)
  select v_integracao, v_fech, 'fechamento', '2026-12-07 12:00-03', '2026-12-08 12:00-03', consentimento_padrao, 18
  from ninho.configuracoes where owner_id = v_uid;

  -- fuse, Encontro 1: 8 no pré, 7 no pós, 6 pares (pareado).
  c := pg_temp.nova_coleta(v_enc1, v_pre, 'pre');
  for i in 1..8 loop
    perform pg_temp.responder(c, 'fuse', i, jsonb_build_object('estresse_agora', 6 + i % 3, 'tensao_corpo_agora', 5 + i % 3));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-13 15:00-03');
  c := pg_temp.nova_coleta(v_enc1, v_pos, 'pos');
  foreach i in array array[1, 2, 3, 4, 5, 6, 9] loop
    perform pg_temp.responder(c, 'fuse', i, jsonb_build_object('estresse_agora', 4 + i % 3, 'tensao_corpo_agora', 3 + i % 3,
      'praticas_semana', jsonb_build_array(case when i % 2 = 0 then 'respiracao' else 'meditacao' end)));
  end loop;
  perform pg_temp.encerrar(c, '2026-11-13 16:05-03');

  -- Hexagon, programa anterior (encerrado), para o panorama da empresa: diagnóstico com 13, dois encontros
  -- (o segundo com pós de 4, protegido) e fechamento com 11. Mesmo aparelho, segredo de outro programa: sem pareamento.
  insert into ninho.programas (empresa_id, nome, objetivo, inicio, fim, status)
  values (v_hex, 'Respira Hexagon', 'Primeiro ciclo: pausas e respiração no atendimento.', '2026-03-03', '2026-05-05', 'encerrado')
  returning id into v_rh;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_rh, 'Diagnóstico Respira', 'diagnostico', 'online', '2026-03-03 10:00-03', 15, 15, 1) returning id into v_rh_diag;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_rh, 'Encontro Respirar', 'encontro', 'online', '2026-03-24 11:30-03', 60, 15, 2) returning id into v_rh_e1;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_rh, 'Encontro Pausa', 'encontro', 'online', '2026-04-07 11:30-03', 60, 15, 3) returning id into v_rh_e2;
  insert into ninho.acoes (programa_id, nome, tipo, formato, inicio, duracao_min, lugares, ordem)
  values (v_rh, 'Fechamento Respira', 'diagnostico', 'online', '2026-05-05 10:00-03', 15, 15, 4) returning id into v_rh_fech;

  c := pg_temp.nova_coleta(v_rh_diag, v_diag_v, 'diagnostico');
  for i in 1..13 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object(
      'estresse_agora', 7 + i % 3, 'foco_semana', 4 + i % 3, 'interrupcoes_semana', 3 + i % 3, 'pressao_prazos', 4 + i % 2,
      'sono_semana', 3 + i % 3, 'desligar_trabalho', 2 + i % 4, 'energia_fim_dia', 3 + i % 3,
      '_demo', case when i <= 7 then 'remoto' else 'hibrido' end));
  end loop;
  perform pg_temp.encerrar(c, '2026-03-03 10:00-03');

  c := pg_temp.nova_coleta(v_rh_e1, v_pre, 'pre');
  for i in 1..12 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', 7 + i % 3, 'tensao_corpo_agora', 6 + i % 3));
  end loop;
  perform pg_temp.encerrar(c, '2026-03-24 11:30-03');
  c := pg_temp.nova_coleta(v_rh_e1, v_pos, 'pos');
  for i in 1..11 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', 4 + i % 3, 'tensao_corpo_agora', 3 + i % 3,
      'praticas_semana', jsonb_build_array(case when i % 3 = 0 then 'meditacao' else 'respiracao' end)));
  end loop;
  perform pg_temp.encerrar(c, '2026-03-24 12:35-03');

  c := pg_temp.nova_coleta(v_rh_e2, v_pre, 'pre');
  for i in 1..10 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', 6 + i % 3, 'tensao_corpo_agora', 5 + i % 3));
  end loop;
  perform pg_temp.encerrar(c, '2026-04-07 11:30-03');
  c := pg_temp.nova_coleta(v_rh_e2, v_pos, 'pos');
  for i in 1..4 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object('estresse_agora', 4 + i % 2, 'tensao_corpo_agora', 3 + i % 2));
  end loop;
  perform pg_temp.encerrar(c, '2026-04-07 12:35-03');

  c := pg_temp.nova_coleta(v_rh_fech, v_fech, 'fechamento');
  for i in 1..11 loop
    perform pg_temp.responder(c, 'hexagon', i, jsonb_build_object(
      'estresse_agora', 5 + i % 3, 'foco_semana', 5 + i % 3, 'interrupcoes_semana', 3 + i % 2, 'pressao_prazos', 3 + i % 3,
      'sono_semana', 5 + i % 3, 'desligar_trabalho', 4 + i % 4, 'energia_fim_dia', 4 + i % 3,
      'satisfacao_vivencia', 8 + i % 3, 'recomendaria', 8 + i % 3,
      '_texto', case i % 3 when 0 then 'Aprendi a parar dois minutos antes da reunião difícil.' when 1 then 'A respiração virou hábito no fim do turno.'
                           else 'Levo as pausas curtas entre as ligações.' end));
  end loop;
  perform pg_temp.encerrar(c, '2026-05-05 10:00-03');

  insert into ninho.indicadores_externos (programa_id, nome, valor, data_ref, fonte)
  values (v_sc, 'Entregas no prazo (%)', 78, '2026-10-31', 'fuse, painel interno (fictício)');
end $$;

-- Senha local do papel do backend (migração 20261203000100). Só desenvolvimento: em produção a senha é
-- definida à mão (docs/RUNBOOK.md §2) e este arquivo nunca roda.
alter role ninho_api with login password 'ninho-dev-api';
