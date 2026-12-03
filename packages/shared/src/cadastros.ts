import { z } from 'zod';
import { DataHora, Dia, FormatoAcao, MINIMO_RESPOSTAS, Momento, StatusColeta, StatusPrograma, TipoAcao, Uuid } from './comum.js';

const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional();

// ---------- Empresas ----------

export const Empresa = z.object({
  id: Uuid,
  nome: z.string(),
  sigla: z.string().nullable(),
  segmento: z.string().nullable(),
  cidade: z.string().nullable(),
  tamanhoTime: z.number().int().nullable(),
  modeloTrabalho: z.string().nullable(),
  observacoes: z.string().nullable(),
  /** Chave da métrica que o panorama da empresa mostra primeiro. null = estresse percebido agora. */
  metricaPrincipal: z.string().nullable(),
  createdAt: DataHora,
  updatedAt: DataHora,
});
export type Empresa = z.infer<typeof Empresa>;

export const EmpresaCriar = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(120),
  sigla: z.string().trim().max(3, 'Até 3 letras.').nullable().optional(),
  segmento: textoOpcional(120),
  cidade: textoOpcional(120),
  tamanhoTime: z.number().int().positive().nullable().optional(),
  modeloTrabalho: textoOpcional(40),
  observacoes: textoOpcional(4000),
  metricaPrincipal: z.string().trim().min(1).max(60).nullable().optional(),
});
export type EmpresaCriar = z.infer<typeof EmpresaCriar>;

export const EmpresaAtualizar = EmpresaCriar.partial();
export type EmpresaAtualizar = z.infer<typeof EmpresaAtualizar>;

/** Variação do estresse: número (−0.36 = −36%), null sem dados, ou "suprimido" com n abaixo do mínimo. */
export const VariacaoOuSuprimido = z.union([z.number(), z.literal('suprimido')]).nullable();

export const EmpresaResumo = z.object({
  id: Uuid,
  nome: z.string(),
  sigla: z.string().nullable(),
  segmento: z.string().nullable(),
  tamanhoTime: z.number().int().nullable(),
  programaAtual: z.object({ id: Uuid, nome: z.string(), status: StatusPrograma }).nullable(),
  acoes: z.object({ total: z.number().int(), realizadas: z.number().int() }),
  proximaAcao: z.object({ nome: z.string(), inicio: DataHora }).nullable(),
  adesao: z.number().nullable(),
  estresseVariacao: VariacaoOuSuprimido,
});
export type EmpresaResumo = z.infer<typeof EmpresaResumo>;

// ---------- Programas ----------

export const Programa = z.object({
  id: Uuid,
  empresaId: Uuid,
  nome: z.string(),
  objetivo: z.string().nullable(),
  inicio: Dia.nullable(),
  fim: Dia.nullable(),
  status: StatusPrograma,
  minimoRespostas: z.number().int().min(MINIMO_RESPOSTAS),
  createdAt: DataHora,
  updatedAt: DataHora,
});
export type Programa = z.infer<typeof Programa>;

export const ProgramaCriar = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(120),
  objetivo: textoOpcional(2000),
  inicio: Dia.nullable().optional(),
  fim: Dia.nullable().optional(),
  status: StatusPrograma.optional(),
  minimoRespostas: z.number().int().min(MINIMO_RESPOSTAS, 'O mínimo nunca fica abaixo de 5.').optional(),
});
export type ProgramaCriar = z.infer<typeof ProgramaCriar>;

export const ProgramaAtualizar = ProgramaCriar.partial();
export type ProgramaAtualizar = z.infer<typeof ProgramaAtualizar>;

export const EmpresaDetalhe = Empresa.extend({ programas: z.array(Programa) });
export type EmpresaDetalhe = z.infer<typeof EmpresaDetalhe>;

export const IndicadorExterno = z.object({
  id: Uuid,
  programaId: Uuid,
  nome: z.string(),
  valor: z.number(),
  dataRef: Dia,
  fonte: z.string().nullable(),
});
export type IndicadorExterno = z.infer<typeof IndicadorExterno>;

export const IndicadorExternoCriar = z.object({
  nome: z.string().trim().min(1).max(200),
  valor: z.number().finite(),
  dataRef: Dia,
  fonte: textoOpcional(200),
});
export type IndicadorExternoCriar = z.infer<typeof IndicadorExternoCriar>;

// ---------- Ações ----------

export const Acao = z.object({
  id: Uuid,
  programaId: Uuid,
  nome: z.string(),
  tipo: TipoAcao,
  formato: FormatoAcao,
  inicio: DataHora.nullable(),
  duracaoMin: z.number().int().nullable(),
  lugares: z.number().int().positive(),
  local: z.string().nullable(),
  tema: z.string().nullable(),
  ordem: z.number().int(),
  createdAt: DataHora,
  updatedAt: DataHora,
});
export type Acao = z.infer<typeof Acao>;

export const AcaoCriar = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(120),
  tipo: TipoAcao,
  formato: FormatoAcao,
  inicio: DataHora.nullable().optional(),
  duracaoMin: z.number().int().positive().nullable().optional(),
  lugares: z.number().int().positive('Informe quantos lugares foram combinados.'),
  local: textoOpcional(200),
  tema: textoOpcional(200),
  ordem: z.number().int().optional(),
});
export type AcaoCriar = z.infer<typeof AcaoCriar>;

export const AcaoAtualizar = AcaoCriar.partial();
export type AcaoAtualizar = z.infer<typeof AcaoAtualizar>;

export const FiltroAcoes = z.object({
  empresaId: Uuid.optional(),
  programaId: Uuid.optional(),
  momento: z.enum(['todas', 'proximas', 'realizadas']).default('todas'),
  tipo: TipoAcao.optional(),
});
export type FiltroAcoes = z.infer<typeof FiltroAcoes>;

export const AcaoLinha = z.object({
  id: Uuid,
  inicio: DataHora.nullable(),
  nome: z.string(),
  tipo: TipoAcao,
  formato: FormatoAcao,
  lugares: z.number().int(),
  empresa: z.object({ id: Uuid, nome: z.string() }),
  programa: z.object({ id: Uuid, nome: z.string() }),
  /** Ex.: "Pré e pós" com o status mais relevante (aberta > agendada > fechada); null sem coletas. */
  coletasResumo: z.object({ texto: z.string(), status: StatusColeta }).nullable(),
  respostas: z.number().int(),
});
export type AcaoLinha = z.infer<typeof AcaoLinha>;

// ---------- Coletas ----------

export const Coleta = z.object({
  id: Uuid,
  acaoId: Uuid,
  formularioId: Uuid,
  formularioNome: z.string(),
  versaoId: Uuid,
  versaoNumero: z.number().int(),
  momento: Momento,
  token: z.string(),
  link: z.string().url(),
  abreEm: DataHora.nullable(),
  fechaEm: DataHora.nullable(),
  status: StatusColeta,
  statusManual: StatusColeta.nullable(),
  pareia: z.boolean(),
  consentimentoTexto: z.string(),
  limiteRespostas: z.number().int().nullable(),
  respostas: z.number().int(),
  lugares: z.number().int(),
  createdAt: DataHora,
});
export type Coleta = z.infer<typeof Coleta>;

export const ColetaCriar = z
  .object({
    formularioId: Uuid,
    momento: Momento,
    abreEm: DataHora.nullable().optional(),
    fechaEm: DataHora.nullable().optional(),
    pareia: z.boolean().optional(),
    consentimentoTexto: z.string().trim().min(20).max(4000).optional(),
    limiteRespostas: z.number().int().positive().nullable().optional(),
  })
  .refine((c) => !c.abreEm || !c.fechaEm || new Date(c.abreEm) < new Date(c.fechaEm), {
    message: 'O fechamento precisa ser depois da abertura.',
    path: ['fechaEm'],
  });
export type ColetaCriar = z.infer<typeof ColetaCriar>;

export const ColetaAtualizar = z.union([
  z.object({ acao: z.enum(['abrir', 'fechar', 'reabrir']) }).strict(),
  z
    .object({ abreEm: DataHora.nullable().optional(), fechaEm: DataHora.nullable().optional() })
    .strict()
    .refine((c) => c.abreEm !== undefined || c.fechaEm !== undefined, { message: 'Nada para alterar.' }),
]);
export type ColetaAtualizar = z.infer<typeof ColetaAtualizar>;

export const AcaoDetalhe = Acao.extend({
  empresa: z.object({ id: Uuid, nome: z.string() }),
  programa: z.object({ id: Uuid, nome: z.string(), status: StatusPrograma }),
  coletas: z.array(Coleta),
});
export type AcaoDetalhe = z.infer<typeof AcaoDetalhe>;

export const ParametrosQr = z.object({
  formato: z.enum(['png', 'svg']).default('png'),
  tamanho: z.coerce.number().int().min(128).max(2048).default(512),
});
export type ParametrosQr = z.infer<typeof ParametrosQr>;
