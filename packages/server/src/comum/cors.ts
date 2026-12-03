import { cors } from 'hono/cors';
import { env, urlPublica } from './ambiente.js';

/**
 * Painel e página pública chamam `/api` na mesma origem e não precisam de CORS.
 * Só o MCP responde a outras origens (spec 01, "CORS").
 */
export function origensPermitidas(): string[] {
  const base = [urlPublica(), 'http://localhost:5173', 'http://127.0.0.1:5173'];
  const extra = env('NINHO_ORIGENS_EXTRAS');
  return extra ? [...base, ...extra.split(',').map((o) => o.trim()).filter(Boolean)] : base;
}

/** CORS do MCP: o cliente MCP chama sem Origin; navegadores só das origens do Ninho. */
export function corsMcp() {
  return cors({
    origin: (origem) => (!origem || origensPermitidas().includes(origem) ? origem || '*' : null),
    allowHeaders: ['authorization', 'content-type', 'mcp-protocol-version', 'mcp-session-id', 'last-event-id'],
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    exposeHeaders: ['mcp-session-id', 'www-authenticate'],
  });
}
