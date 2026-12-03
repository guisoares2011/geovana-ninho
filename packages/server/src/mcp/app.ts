import { Hono } from 'hono';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { env, supabaseUrl, urlPublica } from '../comum/ambiente.js';
import { validarToken } from '../comum/auth.js';
import { corsMcp } from '../comum/cors.js';
import { paraErroNinho, registrarErro } from '../comum/erros.js';
import { criarServidor } from './servidor.js';

/** Caminho do MCP no domínio do Ninho, igual ao do Sabiá (`/api/mcp`). */
export const CAMINHO_MCP = '/api/mcp';

/** RFC 9728: o metadata do recurso `https://host/api/mcp` fica em `https://host/.well-known/oauth-protected-resource/api/mcp`. */
export const CAMINHO_METADATA = '/.well-known/oauth-protected-resource';

/**
 * Autenticação no padrão do MCP do Sabiá: OAuth 2.1 do Supabase Auth (registro dinâmico de cliente,
 * consentimento em /oauth/consent no app). O Claude manda o access token do Supabase; validamos com
 * `auth.getUser` e agimos como a dona do token.
 */
export function urlMcp(): string {
  return (env('NINHO_MCP_URL') ?? `${urlPublica()}${CAMINHO_MCP}`).replace(/\/+$/, '');
}

export function urlAuthServer(): string {
  return (env('NINHO_AUTH_URL') ?? `${supabaseUrl() ?? ''}/auth/v1`).replace(/\/+$/, '');
}

export function metadataRecurso() {
  return {
    resource: urlMcp(),
    authorization_servers: [urlAuthServer()],
    bearer_methods_supported: ['header'],
    resource_name: 'Ninho',
    resource_documentation: `${urlPublica()}/configuracoes`,
  };
}

export function urlMetadata(): string {
  const mcp = new URL(urlMcp());
  return `${mcp.origin}${CAMINHO_METADATA}${mcp.pathname}`;
}

/** Atende `/api/mcp` e o metadata OAuth (no caminho da RFC 9728 e, por compatibilidade, dentro de `/api/mcp`). */
export function ehRotaMcp(caminho: string): boolean {
  return (
    caminho === CAMINHO_MCP ||
    caminho.startsWith(`${CAMINHO_MCP}/`) ||
    caminho === CAMINHO_METADATA ||
    caminho.startsWith(`${CAMINHO_METADATA}/`)
  );
}

export function criarApp() {
  const app = new Hono({ strict: false });
  app.use('*', corsMcp());

  const metadata = () => metadataRecurso();
  app.get(CAMINHO_METADATA, (c) => c.json(metadata()));
  app.get(`${CAMINHO_METADATA}/*`, (c) => c.json(metadata()));
  app.get(`${CAMINHO_MCP}${CAMINHO_METADATA}`, (c) => c.json(metadata()));
  app.get(`${CAMINHO_MCP}${CAMINHO_METADATA}/*`, (c) => c.json(metadata()));

  app.all(CAMINHO_MCP, async (c) => {
    let sessao;
    try {
      sessao = await validarToken(c.req.header('Authorization'));
    } catch (e) {
      registrarErro('mcp.auth', e);
      return c.json({ erro: { codigo: 'erro_interno', mensagem: 'Não foi possível validar o acesso agora.' } }, 503);
    }
    if (!sessao) {
      return c.json(
        { erro: { codigo: 'nao_autenticado', mensagem: 'Conecte o Ninho no Claude e autorize o acesso.' } },
        401,
        { 'WWW-Authenticate': `Bearer resource_metadata="${urlMetadata()}"` },
      );
    }

    try {
      // Sem sessão no servidor: cada requisição monta o servidor e o transporte (as funções não guardam estado).
      const transporte = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      const servidor = criarServidor(sessao);
      await servidor.connect(transporte);
      return await transporte.handleRequest(c.req.raw);
    } catch (e) {
      const erro = paraErroNinho(e);
      registrarErro('mcp', e);
      return c.json(erro.corpo(), erro.status as 500);
    }
  });

  return app;
}
