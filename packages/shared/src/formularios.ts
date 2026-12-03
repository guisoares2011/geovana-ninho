import { z } from 'zod';
import { DataHora, Momento, Opcao, Sentido, TipoEscala, TipoPergunta, Uuid } from './comum.js';

// ---------- Métricas ----------

export const Metrica = z.object({
  id: Uuid,
  chave: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  tipoEscala: TipoEscala,
  minimo: z.number().nullable(),
  maximo: z.number().nullable(),
  sentido: Sentido,
  unidade: z.string().nullable(),
  dominio: z.string(),
  opcoes: z.array(Opcao).nullable(),
  composta: z.boolean(),
  travada: z.boolean(),
  /** Número de perguntas ligadas à métrica. */
  usadaEm: z.number().int(),
});
export type Metrica = z.infer<typeof Metrica>;

/** Escala padrão de cada tipo; métricas de número e categoria não têm escala fixa. */
export const ESCALA_PADRAO: Record<TipoEscala, { minimo: number | null; maximo: number | null }> = {
  escala_0_10: { minimo: 0, maximo: 10 },
  likert_1_5: { minimo: 1, maximo: 5 },
  sim_nao: { minimo: 0, maximo: 1 },
  numero: { minimo: null, maximo: null },
  categoria: { minimo: null, maximo: null },
};

const metricaBase = z.object({
  chave: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z][a-z0-9_]*$/, 'Use letras minúsculas, números e _ (ex.: estresse_agora).'),
  nome: z.string().trim().min(1).max(120),
  descricao: z.string().trim().max(2000).nullable().optional(),
  tipoEscala: TipoEscala,
  minimo: z.number().finite().nullable().optional(),
  maximo: z.number().finite().nullable().optional(),
  sentido: Sentido,
  unidade: z.string().trim().max(40).nullable().optional(),
  dominio: z.string().trim().min(1).max(60),
  opcoes: z.array(Opcao).min(2).max(30).nullable().optional(),
});

export const MetricaCriar = metricaBase.superRefine((m, ctx) => {
  if (m.tipoEscala === 'categoria' && !m.opcoes?.length) {
    ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Métrica de categoria precisa de opções.' });
  }
  if (m.tipoEscala !== 'categoria' && m.opcoes?.length) {
    ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Só métricas de categoria têm opções.' });
  }
  if (m.minimo != null && m.maximo != null && m.minimo >= m.maximo) {
    ctx.addIssue({ code: 'custom', path: ['maximo'], message: 'O máximo precisa ser maior que o mínimo.' });
  }
});
export type MetricaCriar = z.infer<typeof MetricaCriar>;

/** Escala e sentido só mudam se a métrica não estiver travada (a api devolve 409). */
export const MetricaAtualizar = metricaBase.omit({ chave: true }).partial();
export type MetricaAtualizar = z.infer<typeof MetricaAtualizar>;

// ---------- Perguntas ----------

/** `itens` para escolha única/múltipla; `rotulos` para as pontas das escalas. */
export const OpcoesPergunta = z.object({
  itens: z.array(Opcao).min(2).max(30).optional(),
  rotulos: z
    .object({ min: z.string().max(60).optional(), max: z.string().max(60).optional() })
    .optional(),
});
export type OpcoesPergunta = z.infer<typeof OpcoesPergunta>;

export const Pergunta = z.object({
  id: Uuid,
  ordem: z.number().int(),
  secao: z.string().nullable(),
  texto: z.string(),
  ajuda: z.string().nullable(),
  tipo: TipoPergunta,
  opcoes: OpcoesPergunta.nullable(),
  obrigatoria: z.boolean(),
  metricaId: Uuid.nullable(),
  demografica: z.boolean(),
});
export type Pergunta = z.infer<typeof Pergunta>;

/** Tipo de pergunta compatível com cada tipo de escala de métrica (spec 04). */
export const PERGUNTA_PARA_ESCALA: Record<TipoPergunta, TipoEscala | null> = {
  escala_0_10: 'escala_0_10',
  likert_1_5: 'likert_1_5',
  sim_nao: 'sim_nao',
  escolha_unica: 'categoria',
  multipla_escolha: 'categoria',
  numero: 'numero',
  texto_livre: null,
};

export const PerguntaEntrada = z
  .object({
    ordem: z.number().int().min(1),
    secao: z.string().trim().max(120).nullable().optional(),
    texto: z.string().trim().min(1, 'Escreva a pergunta.').max(500),
    ajuda: z.string().trim().max(500).nullable().optional(),
    tipo: TipoPergunta,
    opcoes: OpcoesPergunta.nullable().optional(),
    obrigatoria: z.boolean().default(true),
    metricaId: Uuid.nullable().optional(),
    demografica: z.boolean().default(false),
  })
  .superRefine((p, ctx) => {
    if (p.tipo === 'texto_livre' && p.metricaId) {
      ctx.addIssue({ code: 'custom', path: ['metricaId'], message: 'Texto livre não pode ser ligado a uma métrica.' });
    }
    if (p.demografica && p.metricaId) {
      ctx.addIssue({ code: 'custom', path: ['metricaId'], message: 'Pergunta demográfica não é ligada a métrica.' });
    }
    if (p.demografica && p.tipo !== 'escolha_unica') {
      ctx.addIssue({ code: 'custom', path: ['tipo'], message: 'Pergunta demográfica é de escolha única.' });
    }
    const escolha = p.tipo === 'escolha_unica' || p.tipo === 'multipla_escolha';
    if (escolha && !p.metricaId && !p.opcoes?.itens?.length) {
      ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Informe as opções.' });
    }
  });
export type PerguntaEntrada = z.infer<typeof PerguntaEntrada>;

export const RascunhoSalvar = z
  .object({ perguntas: z.array(PerguntaEntrada).min(1, 'O formulário precisa de ao menos uma pergunta.').max(60) })
  .superRefine((r, ctx) => {
    const ordens = new Set<number>();
    r.perguntas.forEach((p, i) => {
      if (ordens.has(p.ordem)) ctx.addIssue({ code: 'custom', path: ['perguntas', i, 'ordem'], message: 'Ordem repetida.' });
      ordens.add(p.ordem);
    });
  });
export type RascunhoSalvar = z.infer<typeof RascunhoSalvar>;

/** A partir de 6 perguntas o construtor avisa (spec 04, regra 5). */
export const AVISO_PERGUNTAS = 6;

// ---------- Formulários ----------

export const VersaoResumo = z.object({
  id: Uuid,
  numero: z.number().int(),
  publicadaEm: DataHora.nullable(),
  perguntas: z.number().int(),
});
export type VersaoResumo = z.infer<typeof VersaoResumo>;

export const FormularioItem = z.object({
  id: Uuid,
  nome: z.string(),
  descricao: z.string().nullable(),
  momentoPadrao: Momento.nullable(),
  modelo: z.boolean(),
  versaoPublicada: VersaoResumo.nullable(),
  temRascunho: z.boolean(),
  updatedAt: DataHora,
});
export type FormularioItem = z.infer<typeof FormularioItem>;

export const FiltroFormularios = z.object({
  modelo: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const FormularioCriar = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(120),
  descricao: z.string().trim().max(2000).nullable().optional(),
  momentoPadrao: Momento.nullable().optional(),
  /** Id de um modelo (ou de outro formulário) para copiar as perguntas da última versão publicada. */
  aPartirDe: Uuid.optional(),
});
export type FormularioCriar = z.infer<typeof FormularioCriar>;

export const Versao = z.object({
  id: Uuid,
  numero: z.number().int(),
  publicadaEm: DataHora.nullable(),
  perguntas: z.array(Pergunta),
});
export type Versao = z.infer<typeof Versao>;

export const FormularioDetalhe = z.object({
  id: Uuid,
  nome: z.string(),
  descricao: z.string().nullable(),
  momentoPadrao: Momento.nullable(),
  modelo: z.boolean(),
  updatedAt: DataHora,
  versaoPublicada: Versao.nullable(),
  rascunho: Versao.nullable(),
});
export type FormularioDetalhe = z.infer<typeof FormularioDetalhe>;
