import { Hono } from 'hono';
import { z } from 'zod';
import type { Sql } from 'postgres';
import {
  FiltroFormularios,
  FormularioCriar,
  FormularioDetalhe,
  FormularioItem,
  Metrica,
  MetricaAtualizar,
  MetricaCriar,
  PERGUNTA_PARA_ESCALA,
  ParametrosPagina,
  type PerguntaEntrada,
  RascunhoSalvar,
  Versao,
  pagina as paginaSchema,
} from '../../comum/contratos.js';
import { auditar } from '../../comum/auditoria.js';
import { sql } from '../../comum/db.js';
import { ErroNinho } from '../../comum/erros.js';
import { consulta, corpo, lerCursor, pagina, responder } from '../../comum/http.js';
import { definidos, garantirFormulario, idValido } from '../dono.js';
import { ATOR_PAINEL, type Ambiente } from '../tipos.js';

const perguntasDaVersao = (s: Sql, versaoId: unknown) => s`
  select id, ordem, secao, texto, ajuda, tipo, opcoes, obrigatoria, metrica_id, demografica
  from ninho.perguntas where versao_id = ${versaoId as string} order by ordem`;

async function versao(s: Sql, versaoId: string | null | undefined) {
  if (!versaoId) return null;
  const [v] = await s`select id, numero, publicada_em from ninho.formulario_versoes where id = ${versaoId}`;
  if (!v) return null;
  return { ...v, perguntas: await perguntasDaVersao(s, v.id) };
}

async function detalhe(s: Sql, id: string) {
  const [f] = await s`
    select f.id, f.nome, f.descricao, f.momento_padrao, f.modelo, f.updated_at,
           (select v.id from ninho.formulario_versoes v where v.formulario_id = f.id and v.publicada_em is not null
             order by v.numero desc limit 1) as publicada_id,
           (select v.id from ninho.formulario_versoes v where v.formulario_id = f.id and v.publicada_em is null) as rascunho_id
    from ninho.formularios f where f.id = ${id}`;
  if (!f) throw new ErroNinho('nao_encontrado', 'Formulário não encontrado.');
  const { publicadaId, rascunhoId, ...resto } = f;
  return { ...resto, versaoPublicada: await versao(s, publicadaId as string), rascunho: await versao(s, rascunhoId as string) };
}

/**
 * Pergunta ligada a métrica herda escala e opções da métrica (spec 04, regra 1). Confere a compatibilidade
 * do tipo e copia as opções de categoria; rótulos das pontas continuam da pergunta.
 */
async function prepararPerguntas(s: Sql, perguntas: PerguntaEntrada[]) {
  const ids = [...new Set(perguntas.map((p) => p.metricaId).filter((x): x is string => !!x))];
  const metricas = ids.length
    ? await s`select id, tipo_escala, opcoes from ninho.metricas where id in ${s(ids)}`
    : [];
  type MetricaLida = { id: string; tipoEscala: string; opcoes: NonNullable<PerguntaEntrada['opcoes']>['itens'] };
  const porId = new Map<string, MetricaLida>((metricas as unknown as MetricaLida[]).map((m) => [m.id, m]));
  return perguntas.map((p, i) => {
    let opcoes = p.opcoes ?? null;
    if (p.metricaId) {
      const m = porId.get(p.metricaId);
      if (!m) throw new ErroNinho('entrada_invalida', 'Métrica não encontrada.', { [`perguntas.${i}.metricaId`]: ['Métrica não encontrada.'] });
      if (PERGUNTA_PARA_ESCALA[p.tipo] !== m.tipoEscala) {
        throw new ErroNinho('entrada_invalida', 'O tipo da pergunta não combina com a escala da métrica.', {
          [`perguntas.${i}.tipo`]: ['O tipo da pergunta não combina com a escala da métrica.'],
        });
      }
      opcoes = m.tipoEscala === 'categoria' ? { ...(opcoes ?? {}), itens: m.opcoes } : opcoes?.rotulos ? { rotulos: opcoes.rotulos } : null;
    } else if (p.tipo !== 'escolha_unica' && p.tipo !== 'multipla_escolha') {
      opcoes = opcoes?.rotulos ? { rotulos: opcoes.rotulos } : null;
    }
    return {
      ordem: p.ordem,
      secao: p.secao ?? null,
      texto: p.texto,
      ajuda: p.ajuda ?? null,
      tipo: p.tipo,
      opcoes,
      obrigatoria: p.obrigatoria,
      metricaId: p.metricaId ?? null,
      demografica: p.demografica,
    };
  });
}

async function inserirPerguntas(s: Sql, versaoId: string, perguntas: Awaited<ReturnType<typeof prepararPerguntas>>) {
  if (!perguntas.length) return;
  await s`insert into ninho.perguntas ${s(perguntas.map((p) => ({ ...p, versaoId, opcoes: p.opcoes === null ? null : s.json(p.opcoes as never) })) as never)}`;
}

export const formularios = new Hono<Ambiente>();

formularios.get('/formularios', async (c) => {
  const { userId } = c.get('sessao');
  const { cursor, limite } = consulta(c, ParametrosPagina);
  const { modelo } = consulta(c, FiltroFormularios);
  const desloc = lerCursor(cursor);
  const s = sql();
  const linhas = await s`
    select f.id, f.nome, f.descricao, f.momento_padrao, f.modelo, f.updated_at,
           (select json_build_object('id', v.id, 'numero', v.numero, 'publicadaEm', v.publicada_em,
                                     'perguntas', (select count(*) from ninho.perguntas q where q.versao_id = v.id))
              from ninho.formulario_versoes v where v.formulario_id = f.id and v.publicada_em is not null
              order by v.numero desc limit 1) as versao_publicada,
           exists (select 1 from ninho.formulario_versoes v where v.formulario_id = f.id and v.publicada_em is null) as tem_rascunho
    from ninho.formularios f
    where (f.owner_id = ${userId} or (f.modelo and f.owner_id is null))
      ${modelo === undefined ? s`` : s`and f.modelo = ${modelo}`}
    order by f.modelo, f.nome, f.id
    limit ${limite + 1} offset ${desloc}`;
  return responder(c, paginaSchema(FormularioItem), pagina(linhas, limite, desloc));
});

formularios.post('/formularios', async (c) => {
  const { userId } = c.get('sessao');
  const dados = await corpo(c, FormularioCriar);
  if (dados.aPartirDe) await garantirFormulario(userId, dados.aPartirDe, 'ler');

  const id = await sql().begin(async (s) => {
    let momento: string | null = dados.momentoPadrao ?? null;
    let origem: string | null = null;
    if (dados.aPartirDe) {
      const [o] = await s`
        select f.momento_padrao,
               coalesce((select v.id from ninho.formulario_versoes v where v.formulario_id = f.id and v.publicada_em is not null order by v.numero desc limit 1),
                        (select v.id from ninho.formulario_versoes v where v.formulario_id = f.id and v.publicada_em is null)) as versao_id
        from ninho.formularios f where f.id = ${dados.aPartirDe}`;
      momento ??= (o?.momentoPadrao as string) ?? null;
      origem = (o?.versaoId as string) ?? null;
    }
    const [f] = await s`
      insert into ninho.formularios (owner_id, nome, descricao, momento_padrao)
      values (${userId}, ${dados.nome}, ${dados.descricao ?? null}, ${momento}) returning id`;
    const [v] = await s`insert into ninho.formulario_versoes (formulario_id, numero) values (${f!.id}, 1) returning id`;
    if (origem) {
      await s`
        insert into ninho.perguntas (versao_id, ordem, secao, texto, ajuda, tipo, opcoes, obrigatoria, metrica_id, demografica)
        select ${v!.id}, ordem, secao, texto, ajuda, tipo, opcoes, obrigatoria, metrica_id, demografica
        from ninho.perguntas where versao_id = ${origem}`;
    }
    return f!.id as string;
  });
  return responder(c, FormularioDetalhe, await detalhe(sql(), id), 201);
});

formularios.get('/formularios/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirFormulario(userId, id, 'ler');
  return responder(c, FormularioDetalhe, await detalhe(sql(), id));
});

formularios.put('/formularios/:id/rascunho', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirFormulario(userId, id, 'editar');
  const dados = await corpo(c, RascunhoSalvar);

  const versaoId = await sql().begin(async (s) => {
    await s`select id from ninho.formularios where id = ${id} for update`;
    let [r] = await s`select id from ninho.formulario_versoes where formulario_id = ${id} and publicada_em is null`;
    if (!r) {
      // O rascunho seguinte nasce da última publicada; aqui o conteúdo enviado substitui tudo.
      [r] = await s`
        insert into ninho.formulario_versoes (formulario_id, numero)
        select ${id}, coalesce(max(numero), 0) + 1 from ninho.formulario_versoes where formulario_id = ${id}
        returning id`;
    }
    await s`delete from ninho.perguntas where versao_id = ${r!.id}`;
    await inserirPerguntas(s, r!.id as string, await prepararPerguntas(s, dados.perguntas));
    await s`update ninho.formularios set updated_at = now() where id = ${id}`;
    return r!.id as string;
  });
  return responder(c, Versao, await versao(sql(), versaoId));
});

formularios.post('/formularios/:id/publicar', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirFormulario(userId, id, 'editar');
  const [r] = await sql()`
    select v.id, v.numero, (select count(*)::int from ninho.perguntas q where q.versao_id = v.id) as perguntas
    from ninho.formulario_versoes v where v.formulario_id = ${id} and v.publicada_em is null`;
  if (!r) throw new ErroNinho('conflito', 'Não há rascunho para publicar.');
  if (!r.perguntas) throw new ErroNinho('conflito', 'O rascunho precisa de ao menos uma pergunta.');
  await sql()`update ninho.formulario_versoes set publicada_em = now() where id = ${r.id}`;
  await auditar(ATOR_PAINEL, 'formulario.publicar', id, { versao: r.numero });
  return responder(c, Versao, await versao(sql(), r.id as string));
});

// ---------- Métricas (catálogo global) ----------

const colunasMetrica = () => sql()`
  m.id, m.chave, m.nome, m.descricao, m.tipo_escala, m.minimo, m.maximo, m.sentido, m.unidade, m.dominio, m.opcoes,
  m.composta, m.travada, (select count(*)::int from ninho.perguntas q where q.metrica_id = m.id) as usada_em`;

async function umaMetrica(id: string) {
  const [m] = await sql()`select ${colunasMetrica()} from ninho.metricas m where m.id = ${id}`;
  if (!m) throw new ErroNinho('nao_encontrado', 'Métrica não encontrada.');
  return m;
}

formularios.get('/metricas', async (c) => {
  const { cursor, limite } = consulta(c, ParametrosPagina);
  const { dominio } = consulta(c, z.object({ dominio: z.string().max(60).optional() }));
  const desloc = lerCursor(cursor);
  const s = sql();
  const linhas = await s`
    select ${colunasMetrica()} from ninho.metricas m
    ${dominio ? s`where m.dominio = ${dominio}` : s``}
    order by m.dominio, m.nome, m.id
    limit ${limite + 1} offset ${desloc}`;
  return responder(c, paginaSchema(Metrica), pagina(linhas, limite, desloc));
});

function escalaPadrao(tipo: string, minimo?: number | null, maximo?: number | null) {
  const fixas: Record<string, [number, number]> = { escala_0_10: [0, 10], likert_1_5: [1, 5], sim_nao: [0, 1] };
  const f = fixas[tipo];
  return f ? { minimo: f[0], maximo: f[1] } : { minimo: minimo ?? null, maximo: maximo ?? null };
}

formularios.post('/metricas', async (c) => {
  const dados = await corpo(c, MetricaCriar);
  const s = sql();
  const [m] = await s`
    insert into ninho.metricas (chave, nome, descricao, tipo_escala, minimo, maximo, sentido, unidade, dominio, opcoes)
    values (${dados.chave}, ${dados.nome}, ${dados.descricao ?? null}, ${dados.tipoEscala},
            ${escalaPadrao(dados.tipoEscala, dados.minimo, dados.maximo).minimo}, ${escalaPadrao(dados.tipoEscala, dados.minimo, dados.maximo).maximo},
            ${dados.sentido}, ${dados.unidade ?? null}, ${dados.dominio},
            ${dados.tipoEscala === 'categoria' ? s.json(dados.opcoes as never) : null})
    returning id`;
  return responder(c, Metrica, await umaMetrica(m!.id as string), 201);
});

formularios.patch('/metricas/:id', async (c) => {
  const id = idValido(c.req.param('id'), 'Métrica');
  const atual = await umaMetrica(id);
  const dados = definidos(await corpo(c, MetricaAtualizar));
  const mudaEscala = (['tipoEscala', 'minimo', 'maximo', 'sentido', 'opcoes'] as const).some(
    (k) => k in dados && JSON.stringify(dados[k]) !== JSON.stringify(atual[k]),
  );
  // Regra 5 do CLAUDE.md; o gatilho do banco garante o mesmo, aqui só antecipamos a mensagem.
  if (atual.travada && mudaEscala) throw new ErroNinho('conflito', 'Métrica já usada não muda escala nem sentido. Crie outra métrica.');
  const s = sql();
  const patch: Record<string, unknown> = { ...dados };
  if ('opcoes' in patch) patch.opcoes = patch.opcoes === null ? null : s.json(patch.opcoes as never);
  if (Object.keys(patch).length) await s`update ninho.metricas set ${s(patch as never)} where id = ${id}`;
  return responder(c, Metrica, await umaMetrica(id));
});
