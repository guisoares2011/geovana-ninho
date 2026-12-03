import { z } from 'zod';
import { DataHora, Momento, Opcao, TipoPergunta, Uuid } from './comum.js';

/** `GET /public-api/c/:token`. Nunca traz id de empresa, programa ou resposta. */
export const PerguntaPublica = z.object({
  id: Uuid,
  ordem: z.number().int(),
  secao: z.string().nullable(),
  texto: z.string(),
  ajuda: z.string().nullable(),
  tipo: TipoPergunta,
  obrigatoria: z.boolean(),
  opcoes: z.array(Opcao).nullable(),
  rotulos: z.object({ min: z.string().optional(), max: z.string().optional() }).nullable(),
  minimo: z.number().nullable(),
  maximo: z.number().nullable(),
});
export type PerguntaPublica = z.infer<typeof PerguntaPublica>;

export const ColetaPublica = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('aberta'),
    empresaNome: z.string(),
    programaNome: z.string(),
    acaoNome: z.string(),
    momento: Momento,
    programaRef: z.string(),
    pareia: z.boolean(),
    consentimento: z.string(),
  }),
  // Agendada ou fechada: mensagem gentil, sem detalhes da empresa (spec 05).
  z.object({ status: z.enum(['agendada', 'fechada']) }),
]);
export type ColetaPublica = z.infer<typeof ColetaPublica>;

export const FormularioPublico = z.object({
  coleta: ColetaPublica,
  perguntas: z.array(PerguntaPublica),
});
export type FormularioPublico = z.infer<typeof FormularioPublico>;

export const TAMANHO_MAX_TEXTO = 1000;

export const ItemResposta = z.object({
  perguntaId: Uuid,
  valorNum: z.number().finite().nullable().optional(),
  valorTexto: z.string().max(TAMANHO_MAX_TEXTO, 'Até 1.000 caracteres.').nullable().optional(),
  valorOpcoes: z.array(z.string().max(60)).max(30).nullable().optional(),
});
export type ItemResposta = z.infer<typeof ItemResposta>;

/**
 * `POST /public-api/c/:token/respostas`. O `aparelho` é aceito como texto livre: se não for UUID v4,
 * o backend ignora e gera outro (spec 03), então o contrato não rejeita o envio por isso.
 */
export const RespostaEnvio = z.object({
  aparelho: z.string().max(64).nullable().optional(),
  duracaoSeg: z.number().int().min(0).max(86_400).nullable().optional(),
  itens: z.array(ItemResposta).max(60),
});
export type RespostaEnvio = z.infer<typeof RespostaEnvio>;

export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const RespostaEnviada = z.object({
  aparelho: z.string().regex(UUID_V4),
  proximaAcao: z.object({ nome: z.string(), inicio: DataHora }).nullable(),
});
export type RespostaEnviada = z.infer<typeof RespostaEnviada>;

/** Chaves de `localStorage` usadas pela página pública (spec 05). */
export const chaveAparelho = (programaRef: string) => `ninho:aparelho:${programaRef}`;
export const chaveRespondida = (token: string) => `ninho:respondida:${token}`;
