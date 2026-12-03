import { createServerClient } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { supabaseAnonKey, supabaseUrl } from './ambiente.js';
import type { Sessao } from './auth.js';
import { origensPermitidas } from './cors.js';
import { ErroNinho } from './erros.js';

/**
 * Sessão do painel em cookies httpOnly, no padrão do Sabiá (`@supabase/ssr`, decisão de 03/12/2026).
 * O backend faz login, renovação e saída no Supabase Auth; o navegador só carrega o cookie.
 */
export function supabaseDaRequisicao(c: Context) {
  const url = supabaseUrl();
  const anon = supabaseAnonKey();
  if (!url || !anon) throw new ErroNinho('erro_interno');
  const https = new URL(c.req.url).protocol === 'https:';
  return createServerClient(url, anon, {
    cookieOptions: { path: '/', sameSite: 'lax', httpOnly: true, secure: https },
    cookies: {
      getAll: () => Object.entries(getCookie(c)).map(([name, value]) => ({ name, value })),
      setAll: (lista) => {
        for (const { name, value, options } of lista) {
          setCookie(c, name, value, {
            path: options.path ?? '/',
            maxAge: options.maxAge,
            expires: options.expires,
            // Força httpOnly e Lax mesmo se a biblioteca mandar outra coisa: o front nunca lê o cookie.
            httpOnly: true,
            sameSite: 'Lax',
            secure: https,
          });
        }
      },
    },
  });
}

export function sessaoDoUsuario(user: User, clientId: string | null = null): Sessao {
  return { userId: user.id, email: user.email ?? null, clientId };
}

export function nomeDoUsuario(user: User): string | null {
  const nome = (user.user_metadata as { nome?: unknown } | undefined)?.nome;
  return typeof nome === 'string' && nome.trim() ? nome.trim() : null;
}

type ErroAuth = { status?: number; name?: string; message?: string };

/** O Auth está fora (rede ou 5xx)? Aí é erro nosso, e não "sem sessão". */
export function authIndisponivel(e: ErroAuth | null | undefined): boolean {
  return !!e && (e.name === 'AuthRetryableFetchError' || (typeof e.status === 'number' && e.status >= 500));
}

/**
 * Lê a sessão do cookie, valida no Supabase Auth (`getUser`) e renova o token vencido.
 * Os cookies renovados saem na resposta. Devolve null sem sessão válida.
 */
export async function usuarioDoCookie(c: Context): Promise<User | null> {
  const supabase = supabaseDaRequisicao(c);
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    if (authIndisponivel(error)) {
      console.error(JSON.stringify({ etapa: 'auth.sessao', erro: error.message ?? 'desconhecido' }));
      throw new ErroNinho('erro_interno');
    }
    return null;
  }
  return data.user ?? null;
}

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF: com a sessão em cookie, todo pedido que muda algo precisa vir do próprio Ninho.
 * Navegadores sempre mandam `Origin` em POST/PUT/PATCH/DELETE; pedido sem ele ou de outra origem é recusado.
 */
export function exigirMesmaOrigem(): MiddlewareHandler {
  return async (c, next) => {
    if (METODOS_SEGUROS.has(c.req.method)) return next();
    const origem = c.req.header('Origin');
    const propria = new URL(c.req.url).origin;
    if (!origem || (origem !== propria && !origensPermitidas().includes(origem))) {
      throw new ErroNinho('sem_permissao', 'Pedido recusado: origem não confere.');
    }
    return next();
  };
}
