import { z } from 'zod';

/** Identificadores e datas. Datas em ISO 8601 UTC; dias (sem hora) em AAAA-MM-DD. */
export const Uuid = z.string().uuid();
export const DataHora = z.string().datetime({ offset: true });
export const Dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.');

export const StatusPrograma = z.enum(['rascunho', 'ativo', 'encerrado']);
export type StatusPrograma = z.infer<typeof StatusPrograma>;

export const TipoAcao = z.enum(['encontro', 'vivencia', 'palestra', 'oficina', 'diagnostico', 'pratica']);
export type TipoAcao = z.infer<typeof TipoAcao>;

export const FormatoAcao = z.enum(['online', 'presencial', 'hibrido']);
export type FormatoAcao = z.infer<typeof FormatoAcao>;

export const Momento = z.enum(['diagnostico', 'pre', 'pos', 'pulso', 'fechamento', 'acompanhamento']);
export type Momento = z.infer<typeof Momento>;

export const StatusColeta = z.enum(['agendada', 'aberta', 'fechada']);
export type StatusColeta = z.infer<typeof StatusColeta>;

export const TipoEscala = z.enum(['escala_0_10', 'likert_1_5', 'sim_nao', 'numero', 'categoria']);
export type TipoEscala = z.infer<typeof TipoEscala>;

export const Sentido = z.enum(['maior_melhor', 'menor_melhor', 'neutro']);
export type Sentido = z.infer<typeof Sentido>;

export const TipoPergunta = z.enum([
  'escala_0_10',
  'likert_1_5',
  'sim_nao',
  'escolha_unica',
  'multipla_escolha',
  'numero',
  'texto_livre',
]);
export type TipoPergunta = z.infer<typeof TipoPergunta>;

/** Opção de escolha (pergunta ou métrica de categoria). */
export const Opcao = z.object({
  valor: z.string().min(1).max(60).regex(/^[a-z0-9_]+$/, 'Use letras minúsculas, números e _.'),
  rotulo: z.string().min(1).max(120),
});
export type Opcao = z.infer<typeof Opcao>;

/** Erro padrão de todas as Edge Functions (spec 03). */
export const CodigoErro = z.enum([
  'entrada_invalida',
  'nao_autenticado',
  'sem_permissao',
  'nao_encontrado',
  'coleta_inexistente',
  'conflito',
  'coleta_fechada',
  'coleta_agendada',
  'muitas_requisicoes',
  'erro_interno',
]);
export type CodigoErro = z.infer<typeof CodigoErro>;

export const RespostaErro = z.object({
  erro: z.object({
    codigo: CodigoErro,
    mensagem: z.string(),
    campos: z.record(z.string(), z.array(z.string())).optional(),
  }),
});
export type RespostaErro = z.infer<typeof RespostaErro>;

export const STATUS_HTTP: Record<CodigoErro, number> = {
  entrada_invalida: 400,
  nao_autenticado: 401,
  sem_permissao: 403,
  nao_encontrado: 404,
  coleta_inexistente: 404,
  conflito: 409,
  coleta_fechada: 410,
  coleta_agendada: 410,
  muitas_requisicoes: 429,
  erro_interno: 500,
};

/** Paginação por cursor: `?cursor=&limite=` (padrão 50). */
export const ParametrosPagina = z.object({
  cursor: z.string().max(200).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
});
export type ParametrosPagina = z.infer<typeof ParametrosPagina>;

export const pagina = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ itens: z.array(item), proximoCursor: z.string().nullable() });

export type Pagina<T> = { itens: T[]; proximoCursor: string | null };

/** Mínimo de respostas: nunca abaixo de 5 (CLAUDE.md, regra 2). */
export const MINIMO_RESPOSTAS = 5;

/** Alfabeto dos tokens de coleta: sem caracteres ambíguos (spec 05). */
export const ALFABETO_TOKEN = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
export const TokenColeta = z.string().regex(/^[23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);

export const FRASE_ASSINATURA = 'Se honre, Se ame, Se cuide, Se priorize. Todos os dias.';

export const CONSENTIMENTO_PADRAO =
  'Suas respostas são anônimas. Não pedimos nome, e-mail nem telefone. Ninguém da empresa vê respostas individuais: os resultados aparecem somados, sempre com pelo menos 5 pessoas. Este aparelho guarda um código aleatório para juntar suas respostas de antes e depois, sem saber quem você é. Participar é voluntário e você pode parar a qualquer momento.';
