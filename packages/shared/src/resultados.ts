import { z } from 'zod';
import { DataHora, Dia, FormatoAcao, Momento, Sentido, StatusColeta, StatusPrograma, TipoAcao, TipoEscala, Uuid } from './comum.js';

/**
 * Formatos devolvidos pelas funções SQL de leitura (spec 06). Edge Functions e front só repassam:
 * nenhum valor `suprimido` é recalculado fora do banco (CLAUDE.md, regra 2).
 */

/** Com n abaixo do mínimo: `{ n: null, media: null, suprimido: true }`. */
export const Valor = z.object({
  n: z.number().int().nullable(),
  media: z.number().nullable(),
  suprimido: z.boolean(),
});
export type Valor = z.infer<typeof Valor>;

export const MetricaRef = z.object({
  chave: z.string(),
  nome: z.string(),
  sentido: Sentido,
  minimo: z.number().nullable(),
  maximo: z.number().nullable(),
  tipoEscala: TipoEscala.optional(),
});
export type MetricaRef = z.infer<typeof MetricaRef>;

export const Pareado = z.object({
  pares: z.number().int(),
  melhoraram: z.number().int(),
  iguais: z.number().int(),
  pioraram: z.number().int(),
  mediaDiferenca: z.number(),
});
export type Pareado = z.infer<typeof Pareado>;

export const AntesDepois = z.object({
  metrica: MetricaRef,
  antes: Valor,
  depois: Valor,
  /** −0.36 = −36%; null quando um dos lados está suprimido ou a média de antes é zero. */
  variacao: z.number().nullable(),
  melhora: z.boolean().nullable(),
  /** null = comparação não pareada (menos pares que o mínimo ou coleta sem pareamento). */
  pareado: Pareado.nullable(),
});
export type AntesDepois = z.infer<typeof AntesDepois>;

export const MetricaResumo = z.object({
  metrica: MetricaRef,
  n: z.number().int().nullable(),
  media: z.number().nullable(),
  mediana: z.number().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  suprimido: z.boolean(),
});
export type MetricaResumo = z.infer<typeof MetricaResumo>;

export const ColetaRef = z.object({
  id: Uuid,
  momento: Momento,
  acao: z.object({ id: Uuid, nome: z.string() }),
});
export type ColetaRef = z.infer<typeof ColetaRef>;

export const ResumoColeta = z.object({
  coleta: ColetaRef,
  /** Contagem de respostas (contagens não são suprimidas). */
  n: z.number().int(),
  lugares: z.number().int(),
  adesao: z.number().nullable(),
  metricas: z.array(MetricaResumo),
});
export type ResumoColeta = z.infer<typeof ResumoColeta>;

export const PontoSerie = z.object({
  acao: z.object({ id: Uuid, nome: z.string() }),
  inicio: DataHora.nullable(),
  pre: Valor.nullable(),
  pos: Valor.nullable(),
});
export type PontoSerie = z.infer<typeof PontoSerie>;

export const SerieMetrica = z.object({
  metrica: MetricaRef,
  pontos: z.array(PontoSerie),
});
export type SerieMetrica = z.infer<typeof SerieMetrica>;

export const AdesaoItem = z.object({
  coleta: Uuid,
  acao: z.object({ id: Uuid, nome: z.string(), inicio: DataHora.nullable() }),
  momento: Momento,
  respostas: z.number().int(),
  lugares: z.number().int(),
  adesao: z.number().nullable(),
});
export type AdesaoItem = z.infer<typeof AdesaoItem>;

export const Categorias = z.object({
  metrica: MetricaRef,
  n: z.number().int().nullable(),
  suprimido: z.boolean(),
  /** pct = pessoas ÷ n (0–1). Em múltipla escolha a soma passa de 1. */
  opcoes: z.array(z.object({ valor: z.string(), rotulo: z.string(), pessoas: z.number().int(), pct: z.number() })),
});
export type Categorias = z.infer<typeof Categorias>;

export const Recorte = z.object({
  pergunta: z.object({ id: Uuid, texto: z.string() }),
  metrica: MetricaRef,
  /** Some inteiro se qualquer grupo tiver menos respostas que o mínimo. */
  suprimido: z.boolean(),
  grupos: z.array(z.object({ rotulo: z.string(), n: z.number().int(), media: z.number().nullable() })),
});
export type Recorte = z.infer<typeof Recorte>;

export const Falas = z.object({
  suprimido: z.boolean(),
  /** Embaralhadas e sem data. */
  falas: z.array(z.string()),
});
export type Falas = z.infer<typeof Falas>;

export const ColetaComCategorias = Categorias.extend({ coleta: ColetaRef });
export const ColetaComFalas = Falas.extend({ coleta: ColetaRef });
export const ColetaComRecorte = Recorte.extend({ coleta: ColetaRef });
export type ColetaComCategorias = z.infer<typeof ColetaComCategorias>;
export type ColetaComFalas = z.infer<typeof ColetaComFalas>;
export type ColetaComRecorte = z.infer<typeof ColetaComRecorte>;

export const Panorama = z.object({
  respostasPorSemana: z.array(z.object({ semana: Dia, n: z.number().int() })),
  estresse: z.object({
    antes: Valor,
    depois: Valor,
    variacao: z.number().nullable(),
    /** Estresse: menor é melhor. Calculado no banco; null quando um dos lados está protegido. */
    melhora: z.boolean().nullable(),
    /** Número de ações com pré e pós de estresse. */
    acoes: z.number().int(),
  }),
  adesaoPorPrograma: z.array(
    z.object({ programaId: Uuid, programa: z.string(), empresa: z.string(), adesao: z.number().nullable() }),
  ),
});
export type Panorama = z.infer<typeof Panorama>;

// ---------- Rotas de resultados da api ----------

export const ColetaAbertaInicio = z.object({
  id: Uuid,
  acao: z.object({ id: Uuid, nome: z.string() }),
  empresa: z.object({ id: Uuid, nome: z.string() }),
  momento: Momento,
  link: z.string().url(),
  respostas: z.number().int(),
  lugares: z.number().int(),
  fechaEm: DataHora.nullable(),
});
export type ColetaAbertaInicio = z.infer<typeof ColetaAbertaInicio>;

export const ProximaAcaoInicio = z.object({
  id: Uuid,
  nome: z.string(),
  tipo: TipoAcao,
  formato: FormatoAcao,
  inicio: DataHora,
  empresa: z.object({ id: Uuid, nome: z.string() }),
});
export type ProximaAcaoInicio = z.infer<typeof ProximaAcaoInicio>;

export const UltimoResultado = z.object({
  acao: z.object({ id: Uuid, nome: z.string(), inicio: DataHora.nullable() }),
  empresa: z.object({ id: Uuid, nome: z.string() }),
  antesDepois: z.array(AntesDepois),
});
export type UltimoResultado = z.infer<typeof UltimoResultado>;

export const ResultadosInicio = z.object({
  coletasAbertas: z.array(ColetaAbertaInicio),
  proximasAcoes: z.array(ProximaAcaoInicio),
  ultimoResultado: UltimoResultado.nullable(),
  panorama: Panorama,
});
export type ResultadosInicio = z.infer<typeof ResultadosInicio>;

// ---------- Página da ação (decisão de 21/11/2026: resultado só com a coleta fechada) ----------

/** Resultado de uma coleta fechada. Com a coleta aberta ou agendada, a api devolve `resultado: null`. */
export const ResultadoColeta = z.object({
  metricas: z.array(MetricaResumo),
  praticas: z.array(ColetaComCategorias),
  recortes: z.array(ColetaComRecorte),
  /** null quando o formulário não tem pergunta aberta. */
  falas: ColetaComFalas.nullable(),
});
export type ResultadoColeta = z.infer<typeof ResultadoColeta>;

export const ColetaComResultado = z.object({
  id: Uuid,
  momento: Momento,
  status: StatusColeta,
  /** Contagens não são suprimidas (adesão). */
  respostas: z.number().int(),
  lugares: z.number().int(),
  adesao: z.number().nullable(),
  resultado: ResultadoColeta.nullable(),
});
export type ColetaComResultado = z.infer<typeof ColetaComResultado>;

/** sem_pre_e_pos: a ação não tem as duas coletas · aguardando: alguma ainda não fechou · pronto. */
export const EstadoAntesDepoisAcao = z.enum(['sem_pre_e_pos', 'aguardando', 'pronto']);
export type EstadoAntesDepoisAcao = z.infer<typeof EstadoAntesDepoisAcao>;

export const ResultadosAcao = z.object({
  minimoRespostas: z.number().int(),
  antesDepois: z.object({ estado: EstadoAntesDepoisAcao, itens: z.array(AntesDepois) }),
  coletas: z.array(ColetaComResultado),
});
export type ResultadosAcao = z.infer<typeof ResultadosAcao>;

// ---------- Panorama do programa ----------

export const NumerosProgramas = z.object({
  acoes: z.object({ total: z.number().int(), realizadas: z.number().int() }),
  coletas: z.number().int(),
  respostas: z.number().int(),
  lugares: z.number().int(),
  adesao: z.number().nullable(),
});
export type NumerosProgramas = z.infer<typeof NumerosProgramas>;

/** Ação com pré e pós. `liberado` = as duas coletas fechadas; só então vêm as métricas. */
export const Encontro = z.object({
  acao: z.object({ id: Uuid, nome: z.string(), inicio: DataHora.nullable() }),
  liberado: z.boolean(),
  metricas: z.array(AntesDepois),
});
export type Encontro = z.infer<typeof Encontro>;

/**
 * Média das variações dos encontros liberados, cada encontro com o mesmo peso. Só entram variações visíveis.
 * `acoes` = encontros que entraram; `total` = encontros liberados que mediram a métrica.
 */
export const EfeitoMedio = z.object({
  metrica: MetricaRef,
  variacao: z.number().nullable(),
  melhora: z.boolean().nullable(),
  acoes: z.number().int(),
  total: z.number().int(),
});
export type EfeitoMedio = z.infer<typeof EfeitoMedio>;

export const EstadoDiagnosticoFechamento = z.enum(['sem_diagnostico', 'sem_fechamento', 'aguardando', 'pronto']);
export type EstadoDiagnosticoFechamento = z.infer<typeof EstadoDiagnosticoFechamento>;

export const PanoramaPrograma = z.object({
  programa: z.object({
    id: Uuid,
    nome: z.string(),
    status: StatusPrograma,
    inicio: Dia.nullable(),
    fim: Dia.nullable(),
    minimoRespostas: z.number().int(),
  }),
  /** Chave da métrica principal da empresa (estresse_agora quando não escolhida). */
  metricaPrincipal: z.string(),
  numeros: NumerosProgramas,
  diagnosticoFechamento: z.object({ estado: EstadoDiagnosticoFechamento, itens: z.array(AntesDepois) }),
  encontros: z.array(Encontro),
  efeitoMedio: z.array(EfeitoMedio),
  adesao: z.array(AdesaoItem),
  /** Só coletas fechadas, na ordem das ações. */
  praticas: z.array(ColetaComCategorias),
  falas: z.array(ColetaComFalas),
});
export type PanoramaPrograma = z.infer<typeof PanoramaPrograma>;

// ---------- Panorama da empresa ----------

export const ColetaEmpresaRef = z.object({
  id: Uuid,
  momento: Momento,
  data: DataHora,
  acao: z.object({ id: Uuid, nome: z.string() }),
  programa: z.object({ id: Uuid, nome: z.string() }),
});
export type ColetaEmpresaRef = z.infer<typeof ColetaEmpresaRef>;

/** Média da métrica numa coleta fechada. linhaDeBase = diagnóstico, pulso, fechamento ou acompanhamento; senão, pré. */
export const PontoTime = ColetaEmpresaRef.extend({ linhaDeBase: z.boolean(), valor: Valor });
export type PontoTime = z.infer<typeof PontoTime>;

export const ProgramaLadoALado = z.object({
  id: Uuid,
  nome: z.string(),
  status: StatusPrograma,
  inicio: Dia.nullable(),
  fim: Dia.nullable(),
  minimoRespostas: z.number().int(),
  numeros: NumerosProgramas,
  efeitoMedio: EfeitoMedio.nullable(),
  diagnosticoFechamento: z.object({ estado: EstadoDiagnosticoFechamento, item: AntesDepois.nullable() }),
});
export type ProgramaLadoALado = z.infer<typeof ProgramaLadoALado>;

export const PanoramaEmpresa = z.object({
  empresa: z.object({ id: Uuid, nome: z.string() }),
  metrica: MetricaRef,
  metricaPrincipal: z.string(),
  numeros: NumerosProgramas.extend({
    programas: z.object({ total: z.number().int(), ativos: z.number().int(), encerrados: z.number().int() }),
  }),
  comoOTimeChega: z.array(PontoTime),
  /** Primeiro diagnóstico contra a leitura de linha de base mais recente. Sempre não pareado. */
  comparacao: z.object({ antes: ColetaEmpresaRef, depois: ColetaEmpresaRef, itens: z.array(AntesDepois) }).nullable(),
  programas: z.array(ProgramaLadoALado),
  indicadoresExternos: z.array(
    z.object({
      programa: z.object({ id: Uuid, nome: z.string() }),
      nome: z.string(),
      valor: z.number(),
      dataRef: Dia,
      fonte: z.string().nullable(),
    }),
  ),
});
export type PanoramaEmpresa = z.infer<typeof PanoramaEmpresa>;

export const ParametrosPanoramaEmpresa = z.object({ metrica: z.string().trim().min(1).max(60).optional() });

// ---------- Relatório ----------

export const DadosRelatorio = z.object({
  empresa: z.object({ nome: z.string(), segmento: z.string().nullable(), tamanhoTime: z.number().int().nullable() }),
  programa: z.object({
    id: Uuid,
    nome: z.string(),
    objetivo: z.string().nullable(),
    inicio: Dia.nullable(),
    fim: Dia.nullable(),
    minimoRespostas: z.number().int(),
  }),
  acoes: z.array(
    z.object({
      id: Uuid,
      nome: z.string(),
      tipo: TipoAcao,
      inicio: DataHora.nullable(),
      formato: FormatoAcao,
      lugares: z.number().int(),
      coletas: z.array(z.object({ id: Uuid, momento: Momento, respostas: z.number().int() })),
    }),
  ),
  adesao: z.array(AdesaoItem),
  antesDepois: z.array(z.object({ acao: z.string(), acaoId: Uuid, itens: z.array(AntesDepois) })),
  diagnosticoFechamento: z.array(AntesDepois),
  series: z.array(SerieMetrica),
  praticas: z.array(ColetaComCategorias),
  recortes: z.array(ColetaComRecorte),
  falas: z.array(ColetaComFalas),
  indicadoresExternos: z.array(
    z.object({ nome: z.string(), valor: z.number(), dataRef: Dia, fonte: z.string().nullable() }),
  ),
  avisos: z.array(z.string()),
});
export type DadosRelatorio = z.infer<typeof DadosRelatorio>;

export const ParametrosPedidoRelatorio = z.object({ programaId: Uuid, acaoId: Uuid.optional() });
export const PedidoRelatorio = z.object({ texto: z.string() });
export type PedidoRelatorio = z.infer<typeof PedidoRelatorio>;
