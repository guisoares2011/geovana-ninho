import { z } from 'zod';
import { MINIMO_RESPOSTAS, Uuid } from './comum.js';

export const Configuracoes = z.object({
  consentimentoPadrao: z.string(),
  retencaoMeses: z.number().int(),
  /** Mínimo de respostas por programa, editável aqui e no cabeçalho da empresa. */
  programas: z.array(
    z.object({ id: Uuid, nome: z.string(), empresaNome: z.string(), minimoRespostas: z.number().int().min(MINIMO_RESPOSTAS) }),
  ),
});
export type Configuracoes = z.infer<typeof Configuracoes>;

export const ConfiguracoesSalvar = z.object({
  consentimentoPadrao: z.string().trim().min(20, 'O termo precisa explicar o anonimato.').max(4000),
  retencaoMeses: z.number().int().min(1).max(120),
});
export type ConfiguracoesSalvar = z.infer<typeof ConfiguracoesSalvar>;
