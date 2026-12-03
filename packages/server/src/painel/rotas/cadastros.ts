import { Hono } from 'hono';
import { z } from 'zod';
import {
  Acao,
  AcaoAtualizar,
  AcaoCriar,
  AcaoDetalhe,
  AcaoLinha,
  Empresa,
  EmpresaAtualizar,
  EmpresaCriar,
  EmpresaDetalhe,
  EmpresaResumo,
  FiltroAcoes,
  IndicadorExterno,
  IndicadorExternoCriar,
  type Momento,
  ParametrosPagina,
  Programa,
  ProgramaAtualizar,
  ProgramaCriar,
  type StatusColeta,
  pagina as paginaSchema,
} from '../../comum/contratos.js';
import { sql } from '../../comum/db.js';
import { ErroNinho } from '../../comum/erros.js';
import { corpo, consulta, lerCursor, pagina, responder } from '../../comum/http.js';
import { definidos, garantirAcao, garantirEmpresa, garantirPrograma } from '../dono.js';
import type { Ambiente } from '../tipos.js';
import { buscarColetas } from './coletas.js';

const colunasEmpresa = () =>
  sql()`id, nome, sigla, segmento, cidade, tamanho_time, modelo_trabalho, observacoes, metrica_principal, created_at, updated_at`;
const colunasPrograma = () => sql()`id, empresa_id, nome, objetivo, inicio, fim, status, minimo_respostas, created_at, updated_at`;
const colunasAcao = () => sql()`id, programa_id, nome, tipo, formato, inicio, duracao_min, lugares, local, tema, ordem, created_at, updated_at`;

const ROTULO_MOMENTO: Record<Momento, string> = {
  diagnostico: 'Diagnóstico',
  pre: 'Pré',
  pos: 'Pós',
  pulso: 'Pulso',
  fechamento: 'Fechamento',
  acompanhamento: 'Acompanhamento',
};

/** "Pré e pós", "Diagnóstico, pré e pós". Texto de exibição, não métrica. */
export function resumoColetas(coletas: { momento: Momento; status: StatusColeta }[]) {
  if (!coletas.length) return null;
  const nomes = [...new Set(coletas.map((c) => ROTULO_MOMENTO[c.momento]))].map((n, i) => (i === 0 ? n : n.toLowerCase()));
  const texto = nomes.length === 1 ? nomes[0]! : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
  const status: StatusColeta = coletas.some((c) => c.status === 'aberta')
    ? 'aberta'
    : coletas.some((c) => c.status === 'agendada')
      ? 'agendada'
      : 'fechada';
  return { texto, status };
}

export const cadastros = new Hono<Ambiente>();

// ---------- Empresas ----------

cadastros.get('/empresas', async (c) => {
  const { userId } = c.get('sessao');
  const { cursor, limite } = consulta(c, ParametrosPagina);
  const { busca } = consulta(c, z.object({ busca: z.string().trim().max(120).optional() }));
  const desloc = lerCursor(cursor);
  const [linha] = await sql()`select ninho.fn_lista_empresas(${userId}, ${busca || null}, ${limite + 1}, ${desloc}) as itens`;
  return responder(c, paginaSchema(EmpresaResumo), pagina(linha?.itens ?? [], limite, desloc));
});

cadastros.post('/empresas', async (c) => {
  const { userId } = c.get('sessao');
  const dados = await corpo(c, EmpresaCriar);
  const [e] = await sql()`
    insert into ninho.empresas ${sql()({ ...definidos(dados), ownerId: userId } as never)}
    returning ${colunasEmpresa()}`;
  return responder(c, Empresa, e, 201);
});

cadastros.get('/empresas/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirEmpresa(userId, id);
  const [e] = await sql()`select ${colunasEmpresa()} from ninho.empresas where id = ${id}`;
  const programas = await sql()`
    select ${colunasPrograma()} from ninho.programas where empresa_id = ${id}
    order by case status when 'ativo' then 0 when 'rascunho' then 1 else 2 end, inicio desc nulls last, created_at desc`;
  return responder(c, EmpresaDetalhe, { ...e, programas });
});

cadastros.patch('/empresas/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirEmpresa(userId, id);
  const dados = definidos(await corpo(c, EmpresaAtualizar));
  const [e] = Object.keys(dados).length
    ? await sql()`update ninho.empresas set ${sql()(dados as never)} where id = ${id} returning ${colunasEmpresa()}`
    : await sql()`select ${colunasEmpresa()} from ninho.empresas where id = ${id}`;
  return responder(c, Empresa, e);
});

// ---------- Programas ----------

cadastros.post('/empresas/:id/programas', async (c) => {
  const { userId } = c.get('sessao');
  const empresaId = c.req.param('id');
  await garantirEmpresa(userId, empresaId);
  const dados = await corpo(c, ProgramaCriar);
  const [p] = await sql()`
    insert into ninho.programas ${sql()({ ...definidos(dados), empresaId } as never)}
    returning ${colunasPrograma()}`;
  return responder(c, Programa, p, 201);
});

cadastros.patch('/programas/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirPrograma(userId, id);
  const dados = definidos(await corpo(c, ProgramaAtualizar));
  const [p] = Object.keys(dados).length
    ? await sql()`update ninho.programas set ${sql()(dados as never)} where id = ${id} returning ${colunasPrograma()}`
    : await sql()`select ${colunasPrograma()} from ninho.programas where id = ${id}`;
  return responder(c, Programa, p);
});

cadastros.get('/programas/:id/indicadores', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirPrograma(userId, id);
  const itens = await sql()`
    select id, programa_id, nome, valor, data_ref, fonte from ninho.indicadores_externos
    where programa_id = ${id} order by data_ref, nome`;
  return responder(c, z.array(IndicadorExterno), itens);
});

cadastros.post('/programas/:id/indicadores', async (c) => {
  const { userId } = c.get('sessao');
  const programaId = c.req.param('id');
  await garantirPrograma(userId, programaId);
  const dados = await corpo(c, IndicadorExternoCriar);
  const [i] = await sql()`
    insert into ninho.indicadores_externos ${sql()({ ...definidos(dados), programaId } as never)}
    returning id, programa_id, nome, valor, data_ref, fonte`;
  return responder(c, IndicadorExterno, i, 201);
});

// ---------- Ações ----------

cadastros.get('/acoes', async (c) => {
  const { userId } = c.get('sessao');
  const { cursor, limite } = consulta(c, ParametrosPagina);
  const filtro = consulta(c, FiltroAcoes);
  const desloc = lerCursor(cursor);
  const s = sql();
  const ordem =
    filtro.momento === 'proximas' ? s`a.inicio asc nulls last, a.ordem` : s`a.inicio desc nulls first, a.ordem desc`;
  const linhas = await s`
    select a.id, a.inicio, a.nome, a.tipo, a.formato, a.lugares,
           json_build_object('id', e.id, 'nome', e.nome) as empresa,
           json_build_object('id', p.id, 'nome', p.nome) as programa,
           coalesce((select json_agg(json_build_object('momento', c.momento, 'status', ninho.status_coleta(c)) order by c.created_at)
                       from ninho.coletas c where c.acao_id = a.id), '[]') as coletas,
           (select count(*)::int from ninho.respostas r join ninho.coletas c on c.id = r.coleta_id where c.acao_id = a.id) as respostas
    from ninho.acoes a
    join ninho.programas p on p.id = a.programa_id
    join ninho.empresas e on e.id = p.empresa_id
    where e.owner_id = ${userId}
      ${filtro.empresaId ? s`and e.id = ${filtro.empresaId}` : s``}
      ${filtro.programaId ? s`and p.id = ${filtro.programaId}` : s``}
      ${filtro.tipo ? s`and a.tipo = ${filtro.tipo}` : s``}
      ${filtro.momento === 'proximas' ? s`and (a.inicio is null or a.inicio > now())` : s``}
      ${filtro.momento === 'realizadas' ? s`and a.inicio <= now()` : s``}
    order by ${ordem}, a.id
    limit ${limite + 1} offset ${desloc}`;
  const itens = linhas.map(({ coletas, ...l }) => ({ ...l, coletasResumo: resumoColetas(coletas) }));
  return responder(c, paginaSchema(AcaoLinha), pagina(itens, limite, desloc));
});

cadastros.post('/programas/:id/acoes', async (c) => {
  const { userId } = c.get('sessao');
  const programaId = c.req.param('id');
  await garantirPrograma(userId, programaId);
  const dados = await corpo(c, AcaoCriar);
  const ordem =
    dados.ordem ??
    ((await sql()`select coalesce(max(ordem), 0) + 1 as o from ninho.acoes where programa_id = ${programaId}`)[0]?.o as number);
  const [a] = await sql()`
    insert into ninho.acoes ${sql()({ ...definidos(dados), ordem, programaId } as never)}
    returning ${colunasAcao()}`;
  return responder(c, Acao, a, 201);
});

cadastros.get('/acoes/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirAcao(userId, id);
  const [a] = await sql()`
    select ${sql()`a.id, a.programa_id, a.nome, a.tipo, a.formato, a.inicio, a.duracao_min, a.lugares, a.local, a.tema, a.ordem, a.created_at, a.updated_at`},
           json_build_object('id', e.id, 'nome', e.nome) as empresa,
           json_build_object('id', p.id, 'nome', p.nome, 'status', p.status) as programa
    from ninho.acoes a join ninho.programas p on p.id = a.programa_id join ninho.empresas e on e.id = p.empresa_id
    where a.id = ${id}`;
  const coletas = await buscarColetas(sql()`c.acao_id = ${id}`);
  return responder(c, AcaoDetalhe, { ...a, coletas });
});

cadastros.patch('/acoes/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirAcao(userId, id);
  const dados = definidos(await corpo(c, AcaoAtualizar));
  const [a] = Object.keys(dados).length
    ? await sql()`update ninho.acoes set ${sql()(dados as never)} where id = ${id} returning ${colunasAcao()}`
    : await sql()`select ${colunasAcao()} from ninho.acoes where id = ${id}`;
  if (!a) throw new ErroNinho('nao_encontrado');
  return responder(c, Acao, a);
});
