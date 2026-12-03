-- fn_categorias, fn_recorte e fn_falas (spec 06).

-- Distribuição de uma métrica de categoria: pessoas por opção e % sobre quem respondeu.
create function ninho.fn_categorias(p_owner uuid, p_coleta uuid, p_metrica text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_min int;
  m ninho.metricas;
  v_n int;
  v_opcoes jsonb;
begin
  v_min := ninho._checar_programa(p_owner, ninho._checar_coleta(p_owner, p_coleta));
  select * into m from ninho.metricas where chave = p_metrica;
  if m.id is null then
    perform ninho._erro('nao_encontrado', 'Métrica não encontrada.');
  end if;
  if m.tipo_escala <> 'categoria' then
    perform ninho._erro('entrada_invalida', 'Esta métrica não é de categoria.');
  end if;

  select count(distinct r.id) into v_n
  from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
  where r.coleta_id = p_coleta and ri.metrica_id = m.id and cardinality(ri.valor_opcoes) > 0;

  if v_n < v_min then
    return jsonb_build_object('metrica', ninho._metrica_ref(m), 'n', null, 'suprimido', true, 'opcoes', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'valor', o.valor, 'rotulo', o.rotulo, 'pessoas', o.pessoas, 'pct', round(o.pessoas::numeric / v_n, 2)
         ) order by o.pos), '[]'::jsonb)
    into v_opcoes
  from (
    select op ->> 'valor' as valor, op ->> 'rotulo' as rotulo, pos,
           (select count(distinct r.id)
              from ninho.respostas r join ninho.respostas_itens ri on ri.resposta_id = r.id
             where r.coleta_id = p_coleta and ri.metrica_id = m.id and (op ->> 'valor') = any(ri.valor_opcoes)) as pessoas
    from jsonb_array_elements(m.opcoes) with ordinality as t(op, pos)
  ) o;

  return jsonb_build_object('metrica', ninho._metrica_ref(m), 'n', v_n, 'suprimido', false, 'opcoes', v_opcoes);
end $$;

-- Recorte demográfico: média da métrica por grupo da pergunta demográfica.
-- Quem respondeu a métrica sem responder a demográfica forma o grupo "Não informado"; ele também
-- precisa do mínimo, senão daria para deduzir esse grupo por subtração do total.
-- Se qualquer grupo tiver menos que o mínimo, o recorte inteiro some.
create function ninho.fn_recorte(p_owner uuid, p_coleta uuid, p_metrica text, p_pergunta_demografica uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_min int;
  m ninho.metricas;
  q ninho.perguntas;
  v_grupos jsonb;
  v_menor int;
  v_qtd int;
begin
  v_min := ninho._checar_programa(p_owner, ninho._checar_coleta(p_owner, p_coleta));
  select * into m from ninho.metricas where chave = p_metrica;
  if m.id is null then
    perform ninho._erro('nao_encontrado', 'Métrica não encontrada.');
  end if;
  if not ninho._metrica_numerica(m.tipo_escala) then
    perform ninho._erro('entrada_invalida', 'O recorte só existe para métricas com média.');
  end if;
  select q2.* into q
  from ninho.perguntas q2 join ninho.coletas c on c.versao_id = q2.versao_id
  where q2.id = p_pergunta_demografica and c.id = p_coleta and q2.demografica;
  if q.id is null then
    perform ninho._erro('entrada_invalida', 'A pergunta não é demográfica desta coleta.');
  end if;

  with base as (
    select r.id,
           (select avg(ri.valor_num) from ninho.respostas_itens ri
             where ri.resposta_id = r.id and ri.metrica_id = m.id) as valor,
           (select ri.valor_opcoes[1] from ninho.respostas_itens ri
             where ri.resposta_id = r.id and ri.pergunta_id = q.id) as grupo
    from ninho.respostas r where r.coleta_id = p_coleta
  ),
  grupos as (
    select coalesce(b.grupo, '__nao_informado') as grupo, count(*) as n, avg(b.valor) as media
    from base b where b.valor is not null
    group by 1
  )
  select min(g.n), count(*),
         jsonb_agg(jsonb_build_object(
           'rotulo', coalesce(
              (select it ->> 'rotulo' from jsonb_array_elements(q.opcoes -> 'itens') it where it ->> 'valor' = g.grupo),
              case when g.grupo = '__nao_informado' then 'Não informado' else g.grupo end),
           'n', g.n,
           'media', round(g.media, 2))
           order by coalesce(
              (select pos from jsonb_array_elements(q.opcoes -> 'itens') with ordinality t(it, pos) where it ->> 'valor' = g.grupo),
              999999))
    into v_menor, v_qtd, v_grupos
  from grupos g;

  if v_qtd is null or v_qtd = 0 or v_menor < v_min then
    return jsonb_build_object(
      'pergunta', jsonb_build_object('id', q.id, 'texto', q.texto),
      'metrica', ninho._metrica_ref(m), 'suprimido', true, 'grupos', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'pergunta', jsonb_build_object('id', q.id, 'texto', q.texto),
    'metrica', ninho._metrica_ref(m), 'suprimido', false, 'grupos', v_grupos);
end $$;

-- Falas (texto livre): só com o mínimo de respostas na coleta, embaralhadas e sem data.
-- volatile por causa do embaralhamento.
create function ninho.fn_falas(p_owner uuid, p_coleta uuid)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_min int;
  v_n int;
  v_falas jsonb;
begin
  v_min := ninho._checar_programa(p_owner, ninho._checar_coleta(p_owner, p_coleta));
  select count(*) into v_n from ninho.respostas where coleta_id = p_coleta;
  if v_n < v_min then
    return jsonb_build_object('suprimido', true, 'falas', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(f.texto order by random()), '[]'::jsonb) into v_falas
  from (
    select btrim(ri.valor_texto) as texto
    from ninho.respostas r
    join ninho.respostas_itens ri on ri.resposta_id = r.id
    join ninho.perguntas q on q.id = ri.pergunta_id
    where r.coleta_id = p_coleta and q.tipo = 'texto_livre' and nullif(btrim(ri.valor_texto), '') is not null
  ) f;

  return jsonb_build_object('suprimido', false, 'falas', v_falas);
end $$;

-- Pacotes por coleta, usados pelos resultados do programa e pelo relatório.
create function ninho._praticas_coletas(p_owner uuid, p_coletas uuid[])
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
           ninho.fn_categorias(p_owner, x.coleta_id, x.chave) || jsonb_build_object('coleta', ninho._coleta_ref(x.coleta_id))
           order by x.ord, x.ordem), '[]'::jsonb)
  from (
    select c.id as coleta_id, m.chave, min(q.ordem) as ordem, array_position(p_coletas, c.id) as ord
    from ninho.coletas c
    join ninho.perguntas q on q.versao_id = c.versao_id
    join ninho.metricas m on m.id = q.metrica_id
    where c.id = any(p_coletas) and m.tipo_escala = 'categoria'
    group by c.id, m.chave
  ) x
$$;

create function ninho._recortes_coletas(p_owner uuid, p_coletas uuid[])
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
           ninho.fn_recorte(p_owner, x.coleta_id, x.chave, x.pergunta_id) || jsonb_build_object('coleta', ninho._coleta_ref(x.coleta_id))
           order by x.ord, x.ordem_demo, x.ordem_metrica), '[]'::jsonb)
  from (
    select c.id as coleta_id, d.id as pergunta_id, d.ordem as ordem_demo, m.chave, min(q.ordem) as ordem_metrica,
           array_position(p_coletas, c.id) as ord
    from ninho.coletas c
    join ninho.perguntas d on d.versao_id = c.versao_id and d.demografica
    join ninho.perguntas q on q.versao_id = c.versao_id
    join ninho.metricas m on m.id = q.metrica_id
    where c.id = any(p_coletas) and ninho._metrica_numerica(m.tipo_escala)
    group by c.id, d.id, d.ordem, m.chave
  ) x
$$;

create function ninho._falas_coletas(p_owner uuid, p_coletas uuid[])
returns jsonb
language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
           ninho.fn_falas(p_owner, x.coleta_id) || jsonb_build_object('coleta', ninho._coleta_ref(x.coleta_id))
           order by x.ord), '[]'::jsonb)
  from (
    select distinct c.id as coleta_id, array_position(p_coletas, c.id) as ord
    from ninho.coletas c
    join ninho.perguntas q on q.versao_id = c.versao_id and q.tipo = 'texto_livre'
    where c.id = any(p_coletas)
  ) x
$$;
