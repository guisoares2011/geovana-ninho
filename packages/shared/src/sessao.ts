import { z } from 'zod';
import { Uuid } from './comum.js';

/**
 * Sessão do painel (decisão de 03/12/2026): o login acontece no backend, que guarda a sessão do Supabase em cookies
 * httpOnly, como no Sabiá. O front nunca vê token nem chave do Supabase.
 */
export const Usuaria = z.object({
  id: Uuid,
  email: z.string().nullable(),
  nome: z.string().nullable(),
});
export type Usuaria = z.infer<typeof Usuaria>;

/** `GET /api/sessao`. Sem sessão, `usuaria` é nulo (não é erro). */
export const SessaoAtual = z.object({ usuaria: Usuaria.nullable() });
export type SessaoAtual = z.infer<typeof SessaoAtual>;

export const Entrar = z.object({
  email: z.string().trim().email('Esse e-mail não parece certo.'),
  senha: z.string().min(1, 'Informe a senha.'),
});
export type Entrar = z.infer<typeof Entrar>;

/** Caminho interno para voltar depois do link (`/algo`), nunca `//outro-site` nem URL absoluta. */
export const CaminhoInterno = z
  .string()
  .max(500)
  .refine((c) => c.startsWith('/') && !c.startsWith('//') && !c.includes('\\'), 'Caminho inválido.');

export function caminhoSeguro(caminho: string | null | undefined): caminho is string {
  return typeof caminho === 'string' && CaminhoInterno.safeParse(caminho).success;
}

export const PedirLink = z.object({
  email: z.string().trim().email('Esse e-mail não parece certo.'),
  proximo: CaminhoInterno.optional(),
});
export type PedirLink = z.infer<typeof PedirLink>;

export const LinkEnviado = z.object({ enviado: z.literal(true) });

/** `GET /api/oauth/autorizacoes/:id`: pedido de acesso do Claude ao MCP (tela /oauth/consent). */
export const AutorizacaoOAuth = z.object({
  cliente: z.object({ nome: z.string().nullable(), uri: z.string().nullable() }),
  email: z.string().nullable(),
  /** Preenchido quando o acesso já foi concedido antes: o front segue direto para cá. */
  redirecionar: z.string().url().nullable(),
});
export type AutorizacaoOAuth = z.infer<typeof AutorizacaoOAuth>;

export const DecisaoOAuth = z.object({ decisao: z.enum(['aprovar', 'recusar']) });
export type DecisaoOAuth = z.infer<typeof DecisaoOAuth>;

export const DecisaoOAuthFeita = z.object({ redirecionar: z.string().url() });
