import { criarApp as criarConta } from './conta/app.js';
import { criarApp as criarMcp, ehRotaMcp } from './mcp/app.js';
import { criarApp as criarPainel } from './painel/app.js';
import { criarApp as criarPublico } from './publico/app.js';

/**
 * Porta de entrada única do backend (spec 01): a Vercel Function `apps/web/api` e o servidor local
 * repassam toda requisição para cá.
 *
 * - `/api/mcp` e `/.well-known/oauth-protected-resource/...`: MCP do Claude (OAuth, somente leitura)
 * - `/api/publico/...`: formulário público, sem login
 * - `/api/sessao/...` e `/api/oauth/...`: login, saída e consentimento OAuth (cookie de sessão)
 * - `/api/...`: painel da Geovana, com o cookie de sessão
 */
const mcp = criarMcp();
const publico = criarPublico();
const conta = criarConta();
const painel = criarPainel();

const comeca = (caminho: string, prefixo: string) => caminho === prefixo || caminho.startsWith(`${prefixo}/`);

/** Parâmetro com o caminho original, posto pelos rewrites do apps/web/vercel.json. */
export const PARAMETRO_ROTA = '__rota';

/**
 * Na Vercel, `/api/x/y` é reescrito para `/api?__rota=/api/x/y`. Se a URL chegar reescrita, devolve a requisição
 * com o caminho original (e sem o parâmetro); senão, devolve a mesma requisição.
 */
export function restaurarCaminho(requisicao: Request): Request {
  const url = new URL(requisicao.url);
  const rota = url.searchParams.get(PARAMETRO_ROTA);
  if (rota === null) return requisicao;
  url.searchParams.delete(PARAMETRO_ROTA);
  if (url.pathname === '/api' || url.pathname === '/api/') url.pathname = rota.startsWith('/') ? rota : `/${rota}`;
  const temCorpo = !['GET', 'HEAD'].includes(requisicao.method);
  return new Request(url, {
    method: requisicao.method,
    headers: requisicao.headers,
    body: temCorpo ? requisicao.body : undefined,
    signal: requisicao.signal,
    ...(temCorpo ? { duplex: 'half' } : {}),
  } as RequestInit);
}

export function tratar(entrada: Request): Response | Promise<Response> {
  const requisicao = restaurarCaminho(entrada);
  const { pathname } = new URL(requisicao.url);
  if (ehRotaMcp(pathname)) return mcp.fetch(requisicao);
  if (comeca(pathname, '/api/publico')) return publico.fetch(requisicao);
  if (comeca(pathname, '/api/sessao') || comeca(pathname, '/api/oauth')) return conta.fetch(requisicao);
  return painel.fetch(requisicao);
}
