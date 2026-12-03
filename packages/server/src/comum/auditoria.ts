import { sql } from './db.js';

/** Registro em ninho.auditoria (spec 09). Nunca grava dados de quem responde. */
export async function auditar(ator: string, acao: string, alvo: string | null, extra?: Record<string, unknown>) {
  await sql()`insert into ninho.auditoria (ator, acao, alvo, extra) values (${ator}, ${acao}, ${alvo}, ${extra ? sql().json(extra as never) : null})`;
}
