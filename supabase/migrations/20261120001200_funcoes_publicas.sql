-- Funções da página pública (spec 03 e 05). Nunca devolvem id de empresa, programa ou resposta.

-- Escala de cada tipo de pergunta. Número usa a escala da métrica, se houver.
create function ninho._escala_pergunta(p_tipo ninho.tipo_pergunta, p_metrica ninho.metricas)
returns numeric[]
language sql immutable set search_path = '' as $$
  select case p_tipo
    when 'escala_0_10' then array[0, 10]::numeric[]
    when 'likert_1_5'  then array[1, 5]::numeric[]
    when 'sim_nao'     then array[0, 1]::numeric[]
    when 'numero'      then array[(p_metrica).minimo, (p_metrica).maximo]
    else array[null, null]::numeric[]
  end
$$;

-- Opções de uma pergunta de escolha: as da pergunta ou, se mapeada, as da métrica.
create function ninho._opcoes_pergunta(p_opcoes jsonb, p_metrica ninho.metricas)
returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(p_opcoes -> 'itens', (p_metrica).opcoes)
$$;

create function ninho.fn_coleta_publica(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c ninho.coletas;
  v_status ninho.status_coleta;
  v_respostas int;
  v_coleta jsonb;
  v_perguntas jsonb;
begin
  select * into c from ninho.coletas where token = p_token;
  if c.id is null then
    perform ninho._erro('coleta_inexistente', 'Não encontramos este formulário. Confira o link.');
  end if;

  v_status := ninho.status_coleta(c);
  if v_status = 'aberta' and c.limite_respostas is not null then
    select count(*) into v_respostas from ninho.respostas where coleta_id = c.id;
    if v_respostas >= c.limite_respostas then
      v_status := 'fechada';
    end if;
  end if;

  if v_status <> 'aberta' then
    -- Mensagem gentil sem detalhes da empresa.
    return jsonb_build_object('coleta', jsonb_build_object('status', v_status), 'perguntas', '[]'::jsonb);
  end if;

  select jsonb_build_object(
           'status', 'aberta',
           'empresaNome', e.nome,
           'programaNome', p.nome,
           'acaoNome', a.nome,
           'momento', c.momento,
           'programaRef', p.ref_publica,
           'pareia', c.pareia,
           'consentimento', c.consentimento_texto)
    into v_coleta
  from ninho.acoes a
  join ninho.programas p on p.id = a.programa_id
  join ninho.empresas e on e.id = p.empresa_id
  where a.id = c.acao_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id,
           'ordem', q.ordem,
           'secao', q.secao,
           'texto', q.texto,
           'ajuda', q.ajuda,
           'tipo', q.tipo,
           'obrigatoria', q.obrigatoria,
           'opcoes', case when q.tipo in ('escolha_unica', 'multipla_escolha') then ninho._opcoes_pergunta(q.opcoes, m) end,
           'rotulos', q.opcoes -> 'rotulos',
           'minimo', (ninho._escala_pergunta(q.tipo, m))[1],
           'maximo', (ninho._escala_pergunta(q.tipo, m))[2]
         ) order by q.ordem), '[]'::jsonb)
    into v_perguntas
  from ninho.perguntas q
  left join ninho.metricas m on m.id = q.metrica_id
  where q.versao_id = c.versao_id;

  return jsonb_build_object('coleta', v_coleta, 'perguntas', v_perguntas);
end $$;

-- Registra uma resposta com toda a validação da spec 03. O UUID do aparelho entra só para virar HMAC
-- com o segredo do programa; o valor puro não é gravado.
create function ninho.fn_registrar_resposta(p_token text, p_aparelho uuid, p_duracao int, p_itens jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c ninho.coletas;
  v_status ninho.status_coleta;
  v_programa ninho.programas;
  v_respostas int;
  v_resposta_id uuid;
  q record;
  it jsonb;
  v_num numeric;
  v_texto text;
  v_opcoes text[];
  v_validas text[];
  v_escala numeric[];
  v_vistos uuid[] := '{}';
  v_proxima jsonb;
begin
  -- Trava a linha da coleta para o limite de respostas não estourar com envios simultâneos.
  select * into c from ninho.coletas where token = p_token for update;
  if c.id is null then
    perform ninho._erro('coleta_inexistente', 'Não encontramos este formulário. Confira o link.');
  end if;

  v_status := ninho.status_coleta(c);
  if v_status = 'agendada' then
    perform ninho._erro('coleta_agendada', 'Este formulário ainda não está aberto.');
  elsif v_status = 'fechada' then
    perform ninho._erro('coleta_fechada', 'Esta coleta já foi encerrada.');
  end if;

  if c.limite_respostas is not null then
    select count(*) into v_respostas from ninho.respostas where coleta_id = c.id;
    if v_respostas >= c.limite_respostas then
      perform ninho._erro('coleta_fechada', 'Esta coleta já recebeu todas as respostas previstas.');
    end if;
  end if;

  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then
    perform ninho._erro('entrada_invalida', 'Envie as respostas em uma lista.');
  end if;

  select p.* into v_programa
  from ninho.acoes a join ninho.programas p on p.id = a.programa_id
  where a.id = c.acao_id;

  -- Toda pergunta enviada precisa ser da versão da coleta, sem repetição.
  for it in select value from jsonb_array_elements(p_itens) loop
    if not exists (
      select 1 from ninho.perguntas pq
      where pq.versao_id = c.versao_id and pq.id::text = it ->> 'perguntaId'
    ) then
      perform ninho._erro('entrada_invalida', 'Há resposta para uma pergunta que não é deste formulário.');
    end if;
    if (it ->> 'perguntaId')::uuid = any(v_vistos) then
      perform ninho._erro('entrada_invalida', 'Pergunta respondida mais de uma vez.');
    end if;
    v_vistos := v_vistos || (it ->> 'perguntaId')::uuid;
  end loop;

  insert into ninho.respostas (coleta_id, aparelho_hash, duracao_seg)
  values (
    c.id,
    case when c.pareia and p_aparelho is not null
         then extensions.hmac(convert_to(p_aparelho::text, 'UTF8'), v_programa.segredo_pareamento, 'sha256') end,
    p_duracao)
  returning id into v_resposta_id;

  for q in
    select qq.*, m as metrica
    from ninho.perguntas qq
    left join ninho.metricas m on m.id = qq.metrica_id
    where qq.versao_id = c.versao_id
    order by qq.ordem
  loop
    select value into it from jsonb_array_elements(p_itens) where value ->> 'perguntaId' = q.id::text;

    v_num := null; v_texto := null; v_opcoes := null;
    if it is not null then
      if jsonb_typeof(it -> 'valorNum') = 'number' then
        v_num := (it ->> 'valorNum')::numeric;
      end if;
      if jsonb_typeof(it -> 'valorTexto') = 'string' then
        v_texto := nullif(btrim(it ->> 'valorTexto'), '');
      end if;
      if jsonb_typeof(it -> 'valorOpcoes') = 'array' then
        select array_agg(distinct x) into v_opcoes
        from jsonb_array_elements_text(it -> 'valorOpcoes') x;
      end if;
    end if;

    if q.tipo in ('escala_0_10', 'likert_1_5', 'sim_nao', 'numero') then
      if v_num is not null then
        v_escala := ninho._escala_pergunta(q.tipo, q.metrica);
        if (v_escala[1] is not null and v_num < v_escala[1]) or (v_escala[2] is not null and v_num > v_escala[2]) then
          perform ninho._erro('entrada_invalida', format('A resposta da pergunta %s está fora da escala.', q.ordem));
        end if;
        if q.tipo <> 'numero' and v_num <> trunc(v_num) then
          perform ninho._erro('entrada_invalida', format('A resposta da pergunta %s precisa ser um número inteiro.', q.ordem));
        end if;
        insert into ninho.respostas_itens (resposta_id, pergunta_id, valor_num) values (v_resposta_id, q.id, v_num);
      elsif q.obrigatoria then
        perform ninho._erro('entrada_invalida', format('Responda a pergunta %s.', q.ordem));
      end if;

    elsif q.tipo in ('escolha_unica', 'multipla_escolha') then
      if v_opcoes is not null and cardinality(v_opcoes) > 0 then
        select array_agg(o ->> 'valor') into v_validas
        from jsonb_array_elements(ninho._opcoes_pergunta(q.opcoes, q.metrica)) o;
        if not (v_opcoes <@ coalesce(v_validas, '{}')) then
          perform ninho._erro('entrada_invalida', format('Opção inválida na pergunta %s.', q.ordem));
        end if;
        if q.tipo = 'escolha_unica' and cardinality(v_opcoes) > 1 then
          perform ninho._erro('entrada_invalida', format('A pergunta %s aceita uma opção só.', q.ordem));
        end if;
        insert into ninho.respostas_itens (resposta_id, pergunta_id, valor_opcoes) values (v_resposta_id, q.id, v_opcoes);
      elsif q.obrigatoria then
        perform ninho._erro('entrada_invalida', format('Responda a pergunta %s.', q.ordem));
      end if;

    else -- texto_livre
      if v_texto is not null then
        if char_length(v_texto) > 1000 then
          perform ninho._erro('entrada_invalida', 'Texto livre com até 1.000 caracteres.');
        end if;
        insert into ninho.respostas_itens (resposta_id, pergunta_id, valor_texto) values (v_resposta_id, q.id, v_texto);
      elsif q.obrigatoria then
        perform ninho._erro('entrada_invalida', format('Responda a pergunta %s.', q.ordem));
      end if;
    end if;
  end loop;

  select jsonb_build_object('nome', a.nome, 'inicio', a.inicio)
    into v_proxima
  from ninho.acoes a
  where a.programa_id = v_programa.id and a.inicio > now()
  order by a.inicio
  limit 1;

  return jsonb_build_object('proximaAcao', v_proxima);
end $$;
