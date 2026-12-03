import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Sessao } from '../comum/auth.js';
import { auditar } from '../comum/auditoria.js';
import { sql } from '../comum/db.js';
import { ErroNinho, paraErroNinho, registrarErro } from '../comum/erros.js';
import { AVISO_FALAS, GUIA_DE_LINGUAGEM, promptRelatorio, REGRA_SUPRESSAO } from './textos.js';

/**
 * Servidor MCP somente leitura (spec 07). Todas as ferramentas usam as mesmas funções SQL do painel,
 * que conferem a dona e aplicam o mínimo de respostas. Nenhuma devolve resposta individual,
 * hash de aparelho ou horário exato de envio.
 */

const id = (oque: string) => z.string().uuid(`Informe o ${oque} (uuid).`);
const LIMITE_PAGINA = 50;
const MAX_FALAS = 200;
const MAX_CARACTERES_FALA = 600;

type Resultado = { content: { type: 'text'; text: string }[]; isError?: boolean };

function texto(dados: unknown): Resultado {
  return { content: [{ type: 'text', text: JSON.stringify(dados) }] };
}

function cursorParaDesloc(cursor?: string) {
  const n = cursor ? Number(cursor) : 0;
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

function paginar<T>(itens: T[], desloc: number) {
  const temMais = itens.length > LIMITE_PAGINA;
  return { itens: itens.slice(0, LIMITE_PAGINA), proximoCursor: temMais ? String(desloc + LIMITE_PAGINA) : null };
}

/** Falas longas são cortadas com aviso (spec 07, "Regras"). */
function cortarFalas<T extends { falas?: string[] }>(bloco: T): T & { aviso?: string } {
  if (!bloco.falas) return bloco;
  let cortadas = false;
  const falas = bloco.falas.slice(0, MAX_FALAS).map((f) => {
    if (f.length <= MAX_CARACTERES_FALA) return f;
    cortadas = true;
    return `${f.slice(0, MAX_CARACTERES_FALA)}…`;
  });
  const sobra = bloco.falas.length > MAX_FALAS;
  return {
    ...bloco,
    falas,
    ...(cortadas || sobra
      ? { aviso: `Falas cortadas: até ${MAX_FALAS} falas e ${MAX_CARACTERES_FALA} caracteres cada.` }
      : {}),
  };
}

export function criarServidor(sessao: Sessao) {
  const owner = sessao.userId;
  const ator = `mcp:${sessao.clientId ?? 'claude'}`;
  const servidor = new McpServer(
    { name: 'ninho', version: '1.0.0' },
    {
      instructions:
        'Ninho: resultados agregados das ações de saúde integrativa da Geovana Grassmann nas empresas interagentes. ' +
        'Somente leitura. Para um relatório, encontre o programa com listar_programas e chame dados_relatorio uma vez. ' +
        'Para a evolução da empresa em vários programas, use panorama_empresa. ' +
        REGRA_SUPRESSAO,
    },
  );

  /** Registra uma ferramenta com auditoria e erros amigáveis. */
  function ferramenta<S extends z.ZodRawShape>(
    nome: string,
    titulo: string,
    descricao: string,
    entrada: S,
    executar: (args: z.objectOutputType<S, z.ZodTypeAny>) => Promise<unknown>,
  ) {
    servidor.registerTool(
      nome,
      { title: titulo, description: descricao, inputSchema: entrada, annotations: { readOnlyHint: true, openWorldHint: false } },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- o tipo dos args vem do schema Zod de cada ferramenta
      (async (args: any): Promise<Resultado> => {
        try {
          const dados = await executar(args);
          const alvo = args?.programa_id ?? args?.acao_id ?? args?.coleta_id ?? args?.empresa_id ?? null;
          await auditar(ator, `mcp.${nome}`, alvo, args);
          return texto(dados);
        } catch (e) {
          const erro = paraErroNinho(e);
          if (erro.codigo === 'erro_interno') registrarErro(`mcp.${nome}`, e);
          return { content: [{ type: 'text', text: erro.message }], isError: true };
        }
      }) as never,
    );
  }

  ferramenta(
    'listar_empresas',
    'Listar empresas interagentes',
    'Empresas interagentes da Geovana com os programas de cada uma (id, nome, status e período). Use os ids nas outras ferramentas. Paginado por cursor.',
    { busca: z.string().max(120).optional().describe('Parte do nome, sigla ou segmento.'), cursor: z.string().optional() },
    async ({ busca, cursor }) => {
      const desloc = cursorParaDesloc(cursor);
      const s = sql();
      const linhas = await s`
        select e.id, e.nome, e.sigla, e.segmento, e.cidade, e.tamanho_time, coalesce(e.metrica_principal, 'estresse_agora') as metrica_principal,
               coalesce((select json_agg(json_build_object('id', p.id, 'nome', p.nome, 'status', p.status, 'inicio', p.inicio, 'fim', p.fim)
                                         order by p.inicio desc nulls last)
                           from ninho.programas p where p.empresa_id = e.id), '[]') as programas
        from ninho.empresas e
        where e.owner_id = ${owner}
          ${busca ? s`and (e.nome ilike ${'%' + busca + '%'} or e.sigla ilike ${'%' + busca + '%'} or e.segmento ilike ${'%' + busca + '%'})` : s``}
        order by e.nome, e.id limit ${LIMITE_PAGINA + 1} offset ${desloc}`;
      return paginar(linhas, desloc);
    },
  );

  ferramenta(
    'listar_programas',
    'Listar programas',
    'Programas (ou ações pontuais) das empresas interagentes, com período, número de ações e de coletas. Filtre por empresa, status ou parte do nome do programa ou da empresa. Paginado por cursor.',
    {
      empresa_id: id('empresa_id').optional(),
      status: z.enum(['rascunho', 'ativo', 'encerrado']).optional(),
      busca: z.string().max(120).optional().describe('Parte do nome do programa ou da empresa.'),
      cursor: z.string().optional(),
    },
    async ({ empresa_id, status, busca, cursor }) => {
      const desloc = cursorParaDesloc(cursor);
      const s = sql();
      const linhas = await s`
        select p.id, p.nome, p.objetivo, p.status, p.inicio, p.fim, p.minimo_respostas,
               json_build_object('id', e.id, 'nome', e.nome) as empresa,
               (select count(*)::int from ninho.acoes a where a.programa_id = p.id) as acoes,
               (select count(*)::int from ninho.coletas c join ninho.acoes a on a.id = c.acao_id where a.programa_id = p.id) as coletas
        from ninho.programas p join ninho.empresas e on e.id = p.empresa_id
        where e.owner_id = ${owner}
          ${empresa_id ? s`and e.id = ${empresa_id}` : s``}
          ${status ? s`and p.status = ${status}` : s``}
          ${busca ? s`and (p.nome ilike ${'%' + busca + '%'} or e.nome ilike ${'%' + busca + '%'})` : s``}
        order by e.nome, p.inicio desc nulls last, p.id limit ${LIMITE_PAGINA + 1} offset ${desloc}`;
      return paginar(linhas, desloc);
    },
  );

  ferramenta(
    'detalhar_programa',
    'Detalhar programa',
    'Ações do programa em ordem (nome, tipo, formato, data, lugares) e as coletas de cada uma (momento, status, respostas e lugares). Contagens de respostas não são protegidas; médias são.',
    { programa_id: id('programa_id') },
    async ({ programa_id }) => {
      const [m] = await sql()`select ninho._checar_programa(${owner}, ${programa_id}) as minimo`;
      const acoes = await sql()`
        select a.id, a.nome, a.tipo, a.formato, a.inicio, a.duracao_min, a.lugares, a.local, a.tema,
               coalesce((select json_agg(json_build_object(
                           'id', c.id, 'momento', c.momento, 'status', ninho.status_coleta(c),
                           'respostas', (select count(*) from ninho.respostas r where r.coleta_id = c.id),
                           'lugares', a.lugares) order by c.created_at)
                         from ninho.coletas c where c.acao_id = a.id), '[]') as coletas
        from ninho.acoes a where a.programa_id = ${programa_id}
        order by a.inicio nulls last, a.ordem, a.nome`;
      return { minimoRespostas: m?.minimo, acoes };
    },
  );

  ferramenta(
    'catalogo_metricas',
    'Catálogo de métricas',
    'Métricas com escala, sentido (maior_melhor, menor_melhor, neutro) e descrição, para ler os números do jeito certo. Ex.: estresse_agora é 0–10 e menor é melhor.',
    { dominio: z.string().max(60).optional() },
    async ({ dominio }) => {
      const s = sql();
      return await s`
        select chave, nome, descricao, tipo_escala, minimo, maximo, sentido, unidade, dominio, opcoes
        from ninho.metricas ${dominio ? s`where dominio = ${dominio}` : s``} order by dominio, nome`;
    },
  );

  ferramenta(
    'obter_formulario',
    'Formulário da coleta',
    'Perguntas da versão do formulário usada na coleta, com a métrica ligada a cada uma (ou "livre"/"demográfica").',
    { coleta_id: id('coleta_id') },
    async ({ coleta_id }) => {
      await sql()`select ninho._checar_coleta(${owner}, ${coleta_id})`;
      const [f] = await sql()`
        select f.nome, v.numero as versao from ninho.coletas c
        join ninho.formulario_versoes v on v.id = c.versao_id join ninho.formularios f on f.id = v.formulario_id
        where c.id = ${coleta_id}`;
      const perguntas = await sql()`
        select q.ordem, q.texto, q.tipo, q.obrigatoria, q.demografica, q.opcoes, m.chave as metrica
        from ninho.coletas c join ninho.perguntas q on q.versao_id = c.versao_id
        left join ninho.metricas m on m.id = q.metrica_id
        where c.id = ${coleta_id} order by q.ordem`;
      return { ...f, perguntas };
    },
  );

  ferramenta(
    'resumo_coleta',
    'Resumo da coleta',
    `Número de respostas, lugares, adesão e, por métrica, n, média, mediana, mínimo e máximo. ${REGRA_SUPRESSAO}`,
    { coleta_id: id('coleta_id') },
    async ({ coleta_id }) => (await sql()`select ninho.fn_resumo_coleta(${owner}, ${coleta_id}) as d`)[0]?.d,
  );

  ferramenta(
    'comparar_antes_depois',
    'Comparar antes e depois',
    'Antes e depois por métrica: médias com n, variação (−0,36 = −36%), se melhorou segundo o sentido da métrica e, quando há pares suficientes do mesmo aparelho, a comparação pareada (quantos melhoraram, ficaram iguais ou pioraram). ' +
      `Informe acao_id (usa as coletas pré e pós da ação) ou coleta_antes_id e coleta_depois_id. ${REGRA_SUPRESSAO}`,
    {
      acao_id: id('acao_id').optional(),
      coleta_antes_id: id('coleta_antes_id').optional(),
      coleta_depois_id: id('coleta_depois_id').optional(),
      metricas: z.array(z.string().max(60)).max(30).optional().describe('Chaves de métricas para filtrar.'),
    },
    async ({ acao_id, coleta_antes_id, coleta_depois_id, metricas }) => {
      if (coleta_antes_id && coleta_depois_id) {
        return (await sql()`select ninho.fn_antes_depois(${owner}, ${coleta_antes_id}, ${coleta_depois_id}, ${metricas ?? null}) as d`)[0]?.d;
      }
      if (!acao_id) throw new ErroNinho('entrada_invalida', 'Informe acao_id, ou coleta_antes_id e coleta_depois_id.');
      const [l] = await sql()`select ninho.fn_antes_depois_acao(${owner}, ${acao_id}) as d`;
      const itens = (l?.d ?? []) as { metrica: { chave: string } }[];
      return metricas?.length ? itens.filter((i) => metricas.includes(i.metrica.chave)) : itens;
    },
  );

  ferramenta(
    'panorama_empresa',
    'Panorama da empresa',
    'Visão de todos os programas de uma empresa interagente numa métrica (a principal da empresa, se nenhuma for pedida): ' +
      'como o time chega ao longo do tempo (média em cada coleta fechada de diagnóstico, pulso, fechamento, acompanhamento e pré), ' +
      'primeiro diagnóstico contra a leitura mais recente, programas lado a lado (adesão, efeito médio por encontro, diagnóstico × fechamento) ' +
      'e indicadores informados pela empresa. Só coletas fechadas. Entre programas não há pareamento: leia como resultado do time, nunca das pessoas. ' +
      REGRA_SUPRESSAO,
    {
      empresa_id: id('empresa_id'),
      metrica: z.string().max(60).optional().describe('Chave da métrica, ex.: sono_semana. Sem ela, a métrica principal da empresa.'),
    },
    async ({ empresa_id, metrica }) =>
      (await sql()`select ninho.fn_panorama_empresa(${owner}, ${empresa_id}, ${metrica ?? null}) as d`)[0]?.d,
  );

  ferramenta(
    'serie_programa',
    'Evolução de uma métrica',
    `Pré e pós de uma métrica em cada ação do programa, em ordem, para ver como o time chegou e saiu de cada encontro. ${REGRA_SUPRESSAO}`,
    { programa_id: id('programa_id'), metrica: z.string().max(60).describe('Chave da métrica, ex.: estresse_agora.') },
    async ({ programa_id, metrica }) => (await sql()`select ninho.fn_serie_programa(${owner}, ${programa_id}, ${metrica}) as d`)[0]?.d,
  );

  ferramenta(
    'adesao_programa',
    'Adesão do programa',
    'Por coleta: respostas, lugares combinados e adesão (respostas ÷ lugares). Lugares são capacidade combinada, não presença.',
    { programa_id: id('programa_id') },
    async ({ programa_id }) => (await sql()`select ninho.fn_adesao_programa(${owner}, ${programa_id}) as d`)[0]?.d,
  );

  ferramenta(
    'falas_coleta',
    'Falas da coleta',
    `Respostas de texto livre da coleta, só quando ela tem o mínimo de respostas. ${AVISO_FALAS}`,
    { coleta_id: id('coleta_id') },
    async ({ coleta_id }) => {
      const [l] = await sql()`select ninho.fn_falas(${owner}, ${coleta_id}) as d`;
      return { ...cortarFalas(l?.d as { falas: string[] }), avisoPrivacidade: AVISO_FALAS };
    },
  );

  ferramenta(
    'indicadores_externos',
    'Indicadores externos',
    'Indicadores informados pela empresa interagente (ex.: entregas no prazo), com data de referência e fonte. Não são medidos pelo Ninho.',
    { programa_id: id('programa_id') },
    async ({ programa_id }) => {
      await sql()`select ninho._checar_programa(${owner}, ${programa_id})`;
      return await sql()`
        select nome, valor, data_ref, fonte from ninho.indicadores_externos
        where programa_id = ${programa_id} order by data_ref, nome`;
    },
  );

  ferramenta(
    'dados_relatorio',
    'Dados do relatório',
    'Tudo o que o relatório de um programa precisa num pacote: empresa interagente, programa, ações e coletas, adesão, antes e depois por ação, ' +
      'diagnóstico × fechamento, séries das métricas, práticas, recortes, falas, indicadores externos e avisos. Com acao_id, o pacote foca numa ação. ' +
      `Leia os avisos antes de escrever. ${REGRA_SUPRESSAO} ${AVISO_FALAS}`,
    { programa_id: id('programa_id'), acao_id: id('acao_id').optional() },
    async ({ programa_id, acao_id }) => {
      const [l] = await sql()`select ninho.fn_dados_relatorio(${owner}, ${programa_id}, ${acao_id ?? null}) as d`;
      const d = l?.d as { falas: { falas: string[] }[] };
      return { ...d, falas: d.falas.map(cortarFalas) };
    },
  );

  servidor.registerPrompt(
    'relatorio_de_acao',
    {
      title: 'Relatório de ação ou programa',
      description: 'Escreve o relatório de um programa (ou de uma ação dele) no modelo da Geovana, a partir de dados_relatorio.',
      argsSchema: { programa_id: z.string().uuid(), acao_id: z.string().uuid().optional() },
    },
    ({ programa_id, acao_id }: { programa_id: string; acao_id?: string }) => ({
      messages: [{ role: 'user', content: { type: 'text', text: promptRelatorio(programa_id, acao_id) } }],
    }),
  );

  servidor.registerResource(
    'guia-de-linguagem',
    'ninho://guia-de-linguagem',
    { title: 'Guia de linguagem', description: 'Regras de voz da Geovana para relatórios.', mimeType: 'text/markdown' },
    (uri: URL) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: GUIA_DE_LINGUAGEM }] }),
  );

  return servidor;
}
