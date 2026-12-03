import { Hono } from 'hono';
import {
  PanoramaEmpresa,
  PanoramaPrograma,
  ParametrosPanoramaEmpresa,
  ParametrosPedidoRelatorio,
  PedidoRelatorio,
  ResultadosAcao,
  ResultadosInicio,
} from '../../comum/contratos.js';
import { auditar } from '../../comum/auditoria.js';
import { sql } from '../../comum/db.js';
import { linkColeta } from '../../comum/links.js';
import { consulta, responder } from '../../comum/http.js';
import { garantirAcao, garantirEmpresa, garantirPrograma } from '../dono.js';
import { ATOR_PAINEL, type Ambiente } from '../tipos.js';

/**
 * Resultados: só repassam o que as funções SQL devolvem (spec 06). Nenhum valor `suprimido`
 * é recalculado aqui (CLAUDE.md, regra 2).
 */
export const resultados = new Hono<Ambiente>();

resultados.get('/resultados/inicio', async (c) => {
  const { userId } = c.get('sessao');
  const [l] = await sql()`select ninho.fn_inicio(${userId}) as dados`;
  const dados = l!.dados as { coletasAbertas: { token: string }[] };
  const coletasAbertas = dados.coletasAbertas.map(({ token, ...resto }) => ({ ...resto, link: linkColeta(token) }));
  return responder(c, ResultadosInicio, { ...dados, coletasAbertas });
});

/** Panorama da empresa: todos os programas, na métrica escolhida ou na principal da empresa. */
resultados.get('/resultados/empresas/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirEmpresa(userId, id);
  const { metrica } = consulta(c, ParametrosPanoramaEmpresa);
  const [l] = await sql()`select ninho.fn_panorama_empresa(${userId}, ${id}, ${metrica ?? null}) as dados`;
  return responder(c, PanoramaEmpresa, l!.dados);
});

/** Panorama do programa. O detalhe de cada ação fica em `/resultados/acoes/:id`. */
resultados.get('/resultados/programas/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirPrograma(userId, id);
  const [l] = await sql()`select ninho.fn_panorama_programa(${userId}, ${id}) as dados`;
  return responder(c, PanoramaPrograma, l!.dados);
});

/** Página da ação: resultado de cada coleta fechada e antes e depois com pré e pós fechados. */
resultados.get('/resultados/acoes/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirAcao(userId, id);
  const [l] = await sql()`select ninho.fn_resultados_acao(${userId}, ${id}) as dados`;
  return responder(c, ResultadosAcao, l!.dados);
});

/** Texto pronto para colar no Claude (spec 06, "Copiar pedido de relatório"). */
export function textoPedido(p: { empresa: string; programa: string; programaId: string; acao?: { nome: string; id: string } | null }) {
  const alvo = p.acao
    ? `da ${p.acao.nome} (acao_id ${p.acao.id}), no programa ${p.programa} da ${p.empresa} (programa_id ${p.programaId})`
    : `do programa ${p.programa} da ${p.empresa} (programa_id ${p.programaId})`;
  const chamada = p.acao ? `\`dados_relatorio\` com programa_id e acao_id` : '`dados_relatorio`';
  return (
    `Gere o relatório ${alvo} usando o MCP do Ninho: chame ${chamada} e escreva no meu modelo, ` +
    'com o n de cada número e a nota de cuidado sobre a NR-1. Não estime valores protegidos.'
  );
}

resultados.get('/relatorio/pedido', async (c) => {
  const { userId } = c.get('sessao');
  const { programaId, acaoId } = consulta(c, ParametrosPedidoRelatorio);
  await garantirPrograma(userId, programaId);
  const [p] = await sql()`
    select p.nome as programa, e.nome as empresa from ninho.programas p join ninho.empresas e on e.id = p.empresa_id
    where p.id = ${programaId}`;
  let acao: { nome: string; id: string } | null = null;
  if (acaoId) {
    await garantirAcao(userId, acaoId);
    const [a] = await sql()`select id, nome from ninho.acoes where id = ${acaoId} and programa_id = ${programaId}`;
    if (a) acao = { id: a.id as string, nome: a.nome as string };
  }
  await auditar(ATOR_PAINEL, 'relatorio.pedido', programaId, acao ? { acaoId: acao.id } : undefined);
  return responder(c, PedidoRelatorio, {
    texto: textoPedido({ empresa: p!.empresa as string, programa: p!.programa as string, programaId, acao }),
  });
});

