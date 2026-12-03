import postgres from 'postgres';
import { env } from './ambiente.js';

/**
 * Conexão Postgres com o papel restrito `ninho_api` (NINHO_DB_URL), pelo pooler do Supabase em modo transação.
 * O papel só alcança o schema `ninho`. O schema não é exposto na API REST, então PostgREST/`.rpc()` não chegam
 * às funções dele (decisões de 20/11/2026 e 03/12/2026 em docs/decisoes.md).
 */
let cliente: postgres.Sql | null = null;

export function sql(): postgres.Sql {
  if (cliente) return cliente;
  const url = env('NINHO_DB_URL');
  if (!url) throw new Error('NINHO_DB_URL ausente');
  cliente = postgres(url, {
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false, // compatível com o pooler em modo transação
    transform: postgres.camel,
    types: {
      // date fica como texto AAAA-MM-DD; numeric e bigint viram number (os valores do Ninho cabem em double).
      dia: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
      numero: { to: 1700, from: [1700, 20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
    connection: { application_name: 'ninho-api' },
  });
  return cliente;
}

/** Converte Date em ISO e remove `undefined`, para validar a saída com os schemas Zod. */
export function json<T = unknown>(valor: unknown): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}
