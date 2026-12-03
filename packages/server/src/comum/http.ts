import type { Context } from 'hono';
import type { z } from 'zod';
import { json } from './db.js';
import { ErroNinho, paraErroNinho, registrarErro } from './erros.js';

function camposDoZod(erro: z.ZodError): Record<string, string[]> {
  const campos: Record<string, string[]> = {};
  for (const issue of erro.issues) {
    const chave = issue.path.join('.') || '_';
    (campos[chave] ??= []).push(issue.message);
  }
  return campos;
}

/** Valida entrada com o schema do contrato; falha vira 400 `entrada_invalida` com `campos`. */
export function validar<S extends z.ZodTypeAny>(schema: S, dados: unknown): z.output<S> {
  const r = schema.safeParse(dados);
  if (!r.success) throw new ErroNinho('entrada_invalida', 'Confira os campos destacados.', camposDoZod(r.error));
  return r.data;
}

export async function corpo<S extends z.ZodTypeAny>(c: Context, schema: S): Promise<z.output<S>> {
  let dados: unknown;
  try {
    dados = await c.req.json();
  } catch {
    throw new ErroNinho('entrada_invalida', 'Envie um JSON válido.');
  }
  return validar(schema, dados);
}

export function consulta<S extends z.ZodTypeAny>(c: Context, schema: S): z.output<S> {
  return validar(schema, c.req.query());
}

/**
 * Valida a saída com o schema do contrato antes de responder. Se o banco devolver algo fora do contrato,
 * é bug nosso: 500 sem detalhe, e o log mostra o caminho do campo.
 */
export function responder<S extends z.ZodTypeAny>(c: Context, schema: S, dados: unknown, status = 200) {
  const r = schema.safeParse(json(dados));
  if (!r.success) {
    console.error(JSON.stringify({ rota: c.req.path, erro: 'saida_fora_do_contrato', issues: r.error.issues.slice(0, 5) }));
    throw new ErroNinho('erro_interno');
  }
  return c.json(r.data, status as 200);
}

export function tratarErro(e: unknown, c: Context) {
  const erro = paraErroNinho(e);
  if (erro.codigo === 'erro_interno') registrarErro(c.req.path, e);
  return c.json(erro.corpo(), erro.status as 500);
}

export function naoEncontrada(c: Context) {
  return c.json(new ErroNinho('nao_encontrado', 'Rota não encontrada.').corpo(), 404);
}

/** Cursor opaco com o deslocamento da página. */
export function lerCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const n = Number(atob(cursor));
    return Number.isInteger(n) && n >= 0 ? n : 0;
  } catch {
    return 0; // cursor malformado volta para a primeira página
  }
}

export function pagina<T>(itens: T[], limite: number, deslocamento: number) {
  const temMais = itens.length > limite;
  return { itens: itens.slice(0, limite), proximoCursor: temMais ? btoa(String(deslocamento + limite)) : null };
}
