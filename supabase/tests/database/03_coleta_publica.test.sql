-- Página pública: status, validação do envio, HMAC do aparelho e nada de identificador puro.
begin;
\ir fixtures.psql.inc
select plan(15);

create temp table ctx as select pg_temp.usuaria('publica@teste.dev') as owner;
alter table ctx add column versao uuid, add column acao uuid, add column acao2 uuid, add column pre uuid, add column pos uuid, add column outra uuid;
update ctx set versao = pg_temp.versao(owner), acao = pg_temp.acao(owner), acao2 = pg_temp.acao(owner);
update ctx set pre = pg_temp.coleta(acao, versao, 'pre'), pos = pg_temp.coleta(acao, versao, 'pos'), outra = pg_temp.coleta(acao2, versao, 'pre');

-- Leitura do formulário
select is(ninho.fn_coleta_publica((select token from ninho.coletas where id = (select pre from ctx))) -> 'coleta' ->> 'status',
          'aberta', 'coleta na janela está aberta');
select is(jsonb_array_length(ninho.fn_coleta_publica((select token from ninho.coletas where id = (select pre from ctx))) -> 'perguntas'),
          4, 'perguntas da versão');
select ok(not (ninho.fn_coleta_publica((select token from ninho.coletas where id = (select pre from ctx))) ?| array['id', 'programaId', 'empresaId']),
          'sem ids internos');

update ninho.coletas set status_manual = 'fechada' where id = (select pos from ctx);
select is(ninho.fn_coleta_publica((select token from ninho.coletas where id = (select pos from ctx))),
          '{"coleta": {"status": "fechada"}, "perguntas": []}'::jsonb, 'fechada não mostra empresa nem perguntas');
select throws_ok('select ninho.fn_coleta_publica(''zzzzzzzzzz'')', 'P0001', 'ninho:coleta_inexistente', 'token inexistente');

-- Envio
select throws_ok(format('select pg_temp.responder(%L, ''p1'', 5)', (select pos from ctx)),
                 'P0001', 'ninho:coleta_fechada', 'não envia para coleta fechada');
select throws_ok(format('select pg_temp.responder(%L, ''p1'', 11)', (select pre from ctx)),
                 'P0001', 'ninho:entrada_invalida', 'valor fora da escala');
select throws_ok(format('select ninho.fn_registrar_resposta((select token from ninho.coletas where id = %L), null, 10, ''[]'')', (select pre from ctx)),
                 'P0001', 'ninho:entrada_invalida', 'pergunta obrigatória ausente');
select throws_ok(format('select pg_temp.responder(%L, ''p1'', 5, ''zz'')', (select pre from ctx)),
                 'P0001', 'ninho:entrada_invalida', 'opção que não existe');
select throws_ok(
  format('select ninho.fn_registrar_resposta((select token from ninho.coletas where id = %L), null, 10, %L)',
         (select pre from ctx), jsonb_build_array(jsonb_build_object('perguntaId', gen_random_uuid(), 'valorNum', 1))),
  'P0001', 'ninho:entrada_invalida', 'pergunta de outro formulário');

-- Pareamento: mesmo aparelho, mesmo hash no programa; outro programa, outro hash.
update ninho.coletas set status_manual = null where id = (select pos from ctx);
select pg_temp.responder((select pre from ctx), 'pessoa-1', 7, 'a', array['respiracao'], 'Texto livre de teste.');
select pg_temp.responder((select pos from ctx), 'pessoa-1', 4);
select pg_temp.responder((select outra from ctx), 'pessoa-1', 6);

select is((select aparelho_hash from ninho.respostas where coleta_id = (select pre from ctx)),
          (select aparelho_hash from ninho.respostas where coleta_id = (select pos from ctx)),
          'pré e pós do mesmo aparelho têm o mesmo hash');
select isnt((select aparelho_hash from ninho.respostas where coleta_id = (select pre from ctx)),
            (select aparelho_hash from ninho.respostas where coleta_id = (select outra from ctx)),
            'programas diferentes dão hashes diferentes');
select is((select count(*)::int from ninho.respostas r
            where position(convert_to(md5('pessoa-1')::uuid::text, 'UTF8') in coalesce(r.aparelho_hash, '')) > 0
               or r::text like '%' || md5('pessoa-1')::uuid::text || '%'),
          0, 'o UUID puro do aparelho não é gravado');
select is((select count(*)::int from information_schema.columns
            where table_schema = 'ninho' and table_name in ('respostas', 'respostas_itens')
              and column_name ~ '(ip|user_agent|email|nome|telefone|geo)'),
          0, 'respostas não têm colunas de IP, user agent, e-mail, nome, telefone ou localização');

-- Limite de respostas
update ninho.coletas set limite_respostas = 1 where id = (select outra from ctx);
select throws_ok(format('select pg_temp.responder(%L, ''p2'', 5)', (select outra from ctx)),
                 'P0001', 'ninho:coleta_fechada', 'limite de respostas atingido');

select * from finish();
rollback;
