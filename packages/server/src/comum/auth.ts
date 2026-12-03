import { createClient } from '@supabase/supabase-js';
import { supabaseAnonKey, supabaseUrl } from './ambiente.js';
import { ErroNinho } from './erros.js';

export type Sessao = { userId: string; email: string | null; clientId: string | null };

function lerBearer(cabecalho: string | null | undefined): string | null {
  const m = cabecalho?.match(/^Bearer\s+(.+)$/i);
  return m?.[1]?.trim() || null;
}

/** `client_id` do JWT (presente nos tokens OAuth emitidos para o Claude). Só lido depois de o Auth validar o token. */
function clientIdDoJwt(token: string): string | null {
  try {
    const parte = token.split('.')[1];
    if (!parte) return null;
    const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='))) as { client_id?: unknown };
    return typeof claims.client_id === 'string' ? claims.client_id : null;
  } catch {
    return null;
  }
}

/**
 * Valida o JWT no Supabase Auth (sessão do painel ou token OAuth do MCP, como no Sabiá).
 * Devolve null se faltar token ou ele não valer; lança erro interno se o Auth estiver fora.
 */
export async function validarToken(cabecalho: string | null | undefined): Promise<Sessao | null> {
  const token = lerBearer(cabecalho);
  if (!token) return null;
  const url = supabaseUrl();
  const anon = supabaseAnonKey();
  if (!url || !anon) throw new ErroNinho('erro_interno');
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error) {
    const e = error as { status?: number; name?: string; message?: string };
    if (e.name === 'AuthRetryableFetchError' || (typeof e.status === 'number' && e.status >= 500)) {
      console.error(JSON.stringify({ etapa: 'auth', erro: e.message ?? 'desconhecido' }));
      throw new ErroNinho('erro_interno');
    }
    return null;
  }
  if (!data.user) return null;
  return { userId: data.user.id, email: data.user.email ?? null, clientId: clientIdDoJwt(token) };
}

export async function exigirSessao(cabecalho: string | null | undefined): Promise<Sessao> {
  const sessao = await validarToken(cabecalho);
  if (!sessao) throw new ErroNinho('nao_autenticado');
  return sessao;
}
