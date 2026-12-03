-- Catálogo inicial de métricas e modelos de formulário (spec 04). Idempotente.

insert into ninho.metricas (chave, nome, descricao, tipo_escala, minimo, maximo, sentido, dominio, opcoes) values
('estresse_agora',       'Estresse percebido agora',           'Como a pessoa avalia o próprio estresse no momento.', 'escala_0_10', 0, 10, 'menor_melhor', 'estresse', null),
('tensao_corpo_agora',   'Tensão no corpo agora',              null, 'escala_0_10', 0, 10, 'menor_melhor', 'estresse', null),
('foco_semana',          'Foco no trabalho na última semana',  null, 'escala_0_10', 0, 10, 'maior_melhor', 'foco', null),
('interrupcoes_semana',  'Interrupções que atrapalham o foco', null, 'likert_1_5', 1, 5,  'menor_melhor', 'foco', null),
('pressao_prazos',       'Pressão por prazos',                 null, 'likert_1_5', 1, 5,  'menor_melhor', 'estresse', null),
('sono_semana',          'Qualidade do sono na última semana', null, 'escala_0_10', 0, 10, 'maior_melhor', 'sono', null),
('desligar_trabalho',    'Facilidade de desligar do trabalho', null, 'escala_0_10', 0, 10, 'maior_melhor', 'sono', null),
('energia_fim_dia',      'Energia ao fim do expediente',       null, 'escala_0_10', 0, 10, 'maior_melhor', 'energia', null),
('satisfacao_vivencia',  'Satisfação com a vivência',          null, 'escala_0_10', 0, 10, 'maior_melhor', 'satisfacao', null),
('recomendaria',         'Recomendaria a vivência',            'Base para NPS.', 'escala_0_10', 0, 10, 'maior_melhor', 'satisfacao', null),
('praticas_semana',      'Práticas usadas na semana',          null, 'categoria', null, null, 'neutro', 'pratica',
  '[{"valor":"respiracao","rotulo":"Respiração"},{"valor":"meditacao","rotulo":"Meditação"},{"valor":"aromaterapia","rotulo":"Aromaterapia"},{"valor":"outra","rotulo":"Outra"}]')
on conflict (chave) do nothing;

-- Modelos: sem dona, versão 1 publicada. As perguntas entram com a versão ainda em rascunho,
-- porque versão publicada não aceita perguntas novas.
do $$
declare
  v_form uuid;
  v_versao uuid;
  m record;
  q jsonb;
  i int;
  v_modelos jsonb := $json$[
    {"nome": "Pré-encontro", "momento": "pre",
     "descricao": "Duas perguntas rápidas no começo do encontro.",
     "perguntas": [
       {"texto": "Como está seu nível de estresse agora?", "tipo": "escala_0_10", "metrica": "estresse_agora", "rotulos": {"min": "nada estressado", "max": "muito estressado"}},
       {"texto": "Quanta tensão você sente no corpo agora?", "tipo": "escala_0_10", "metrica": "tensao_corpo_agora", "rotulos": {"min": "nenhuma", "max": "muita"}}
     ]},
    {"nome": "Pós-encontro", "momento": "pos",
     "descricao": "As mesmas perguntas do pré, as práticas da semana e um recado.",
     "perguntas": [
       {"texto": "Como está seu nível de estresse agora?", "tipo": "escala_0_10", "metrica": "estresse_agora", "rotulos": {"min": "nada estressado", "max": "muito estressado"}},
       {"texto": "Quanta tensão você sente no corpo agora?", "tipo": "escala_0_10", "metrica": "tensao_corpo_agora", "rotulos": {"min": "nenhuma", "max": "muita"}},
       {"texto": "Quais práticas você usou nesta semana?", "tipo": "multipla_escolha", "metrica": "praticas_semana", "obrigatoria": false},
       {"texto": "Quer deixar um recado sobre o encontro?", "tipo": "texto_livre", "obrigatoria": false}
     ]},
    {"nome": "Diagnóstico", "momento": "diagnostico",
     "descricao": "Retrato do time antes do programa.",
     "perguntas": [
       {"texto": "Como está seu nível de estresse agora?", "tipo": "escala_0_10", "metrica": "estresse_agora", "rotulos": {"min": "nada estressado", "max": "muito estressado"}},
       {"texto": "Como foi seu foco no trabalho na última semana?", "tipo": "escala_0_10", "metrica": "foco_semana", "rotulos": {"min": "nada focado", "max": "muito focado"}},
       {"texto": "Com que frequência interrupções atrapalharam seu foco?", "tipo": "likert_1_5", "metrica": "interrupcoes_semana", "rotulos": {"min": "nunca", "max": "sempre"}},
       {"texto": "Quanto a pressão por prazos pesou na sua semana?", "tipo": "likert_1_5", "metrica": "pressao_prazos", "rotulos": {"min": "nada", "max": "muito"}},
       {"texto": "Como foi a qualidade do seu sono na última semana?", "tipo": "escala_0_10", "metrica": "sono_semana", "rotulos": {"min": "muito ruim", "max": "muito boa"}},
       {"texto": "Quão fácil foi desligar do trabalho?", "tipo": "escala_0_10", "metrica": "desligar_trabalho", "rotulos": {"min": "muito difícil", "max": "muito fácil"}},
       {"texto": "Como está sua energia ao fim do expediente?", "tipo": "escala_0_10", "metrica": "energia_fim_dia", "rotulos": {"min": "sem energia", "max": "muita energia"}},
       {"texto": "O que mais pesa na sua rotina hoje?", "tipo": "texto_livre", "obrigatoria": false}
     ]},
    {"nome": "Fechamento", "momento": "fechamento",
     "descricao": "As métricas do diagnóstico, a satisfação com a vivência e o que fica para a rotina.",
     "perguntas": [
       {"texto": "Como está seu nível de estresse agora?", "tipo": "escala_0_10", "metrica": "estresse_agora", "rotulos": {"min": "nada estressado", "max": "muito estressado"}},
       {"texto": "Como foi seu foco no trabalho na última semana?", "tipo": "escala_0_10", "metrica": "foco_semana", "rotulos": {"min": "nada focado", "max": "muito focado"}},
       {"texto": "Com que frequência interrupções atrapalharam seu foco?", "tipo": "likert_1_5", "metrica": "interrupcoes_semana", "rotulos": {"min": "nunca", "max": "sempre"}},
       {"texto": "Quanto a pressão por prazos pesou na sua semana?", "tipo": "likert_1_5", "metrica": "pressao_prazos", "rotulos": {"min": "nada", "max": "muito"}},
       {"texto": "Como foi a qualidade do seu sono na última semana?", "tipo": "escala_0_10", "metrica": "sono_semana", "rotulos": {"min": "muito ruim", "max": "muito boa"}},
       {"texto": "Quão fácil foi desligar do trabalho?", "tipo": "escala_0_10", "metrica": "desligar_trabalho", "rotulos": {"min": "muito difícil", "max": "muito fácil"}},
       {"texto": "Como está sua energia ao fim do expediente?", "tipo": "escala_0_10", "metrica": "energia_fim_dia", "rotulos": {"min": "sem energia", "max": "muita energia"}},
       {"texto": "Quanto você ficou satisfeito com a vivência?", "tipo": "escala_0_10", "metrica": "satisfacao_vivencia", "rotulos": {"min": "nada satisfeito", "max": "muito satisfeito"}},
       {"texto": "Quanto você recomendaria a vivência a um colega?", "tipo": "escala_0_10", "metrica": "recomendaria", "rotulos": {"min": "não recomendaria", "max": "com certeza"}},
       {"texto": "O que você leva para a rotina?", "tipo": "texto_livre", "obrigatoria": true}
     ]}
  ]$json$;
begin
  for m in select value as modelo from jsonb_array_elements(v_modelos) loop
    if exists (select 1 from ninho.formularios where modelo and owner_id is null and nome = m.modelo ->> 'nome') then
      continue;
    end if;

    insert into ninho.formularios (owner_id, nome, descricao, momento_padrao, modelo)
    values (null, m.modelo ->> 'nome', m.modelo ->> 'descricao', (m.modelo ->> 'momento')::ninho.momento, true)
    returning id into v_form;

    insert into ninho.formulario_versoes (formulario_id, numero) values (v_form, 1) returning id into v_versao;

    i := 0;
    for q in select value from jsonb_array_elements(m.modelo -> 'perguntas') loop
      i := i + 1;
      insert into ninho.perguntas (versao_id, ordem, texto, tipo, obrigatoria, metrica_id, opcoes)
      select v_versao, i, q ->> 'texto', (q ->> 'tipo')::ninho.tipo_pergunta,
             coalesce((q ->> 'obrigatoria')::boolean, true),
             met.id,
             case
               when q ? 'rotulos' then jsonb_build_object('rotulos', q -> 'rotulos')
               when met.tipo_escala = 'categoria' then jsonb_build_object('itens', met.opcoes)
             end
      from (select 1) um
      left join ninho.metricas met on met.chave = q ->> 'metrica';
    end loop;

    update ninho.formulario_versoes set publicada_em = now() where id = v_versao;
  end loop;
end $$;
