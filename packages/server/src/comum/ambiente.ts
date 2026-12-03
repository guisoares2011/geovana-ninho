/**
 * Variáveis de ambiente do servidor (Vercel Functions; localmente, packages/server/.env).
 * Valor vazio conta como ausente.
 */
export function env(nome: string): string | undefined {
  const valor = process.env[nome]?.trim();
  return valor ? valor : undefined;
}

/** URL do projeto Supabase. Na Vercel, reaproveita a variável do front se a do servidor não existir. */
export function supabaseUrl(): string | undefined {
  return (env('SUPABASE_URL') ?? env('VITE_SUPABASE_URL'))?.replace(/\/+$/, '');
}

/** Chave anônima (publishable), usada só para validar o JWT no Supabase Auth. */
export function supabaseAnonKey(): string | undefined {
  return env('SUPABASE_ANON_KEY') ?? env('VITE_SUPABASE_ANON_KEY');
}

/** Endereço público do Ninho, base dos links das coletas e do MCP. */
export function urlPublica(): string {
  return (env('NINHO_PUBLIC_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
}
