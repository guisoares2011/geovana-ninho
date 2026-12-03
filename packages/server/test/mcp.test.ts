import { beforeEach, describe, expect, it } from 'vitest';
import { tratar } from '../src/index.js';
import { metadataRecurso, urlMetadata } from '../src/mcp/app.js';
import { promptRelatorio } from '../src/mcp/textos.js';

const ORIGEM = 'https://ninho.exemplo.com.br';

beforeEach(() => {
  process.env.NINHO_PUBLIC_URL = ORIGEM;
  process.env.SUPABASE_URL = 'https://projeto.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon';
  delete process.env.NINHO_MCP_URL;
  delete process.env.NINHO_AUTH_URL;
});

describe('roteamento e MCP no domínio do Ninho (padrão do Sabiá)', () => {
  it('metadata de recurso protegido aponta /api/mcp e o Supabase Auth', async () => {
    expect(metadataRecurso().resource).toBe(`${ORIGEM}/api/mcp`);
    expect(metadataRecurso().authorization_servers).toEqual(['https://projeto.supabase.co/auth/v1']);
    expect(urlMetadata()).toBe(`${ORIGEM}/.well-known/oauth-protected-resource/api/mcp`);

    for (const caminho of ['/.well-known/oauth-protected-resource/api/mcp', '/api/mcp/.well-known/oauth-protected-resource']) {
      const r = await tratar(new Request(`${ORIGEM}${caminho}`));
      expect(r.status).toBe(200);
      expect((await r.json()).resource).toBe(`${ORIGEM}/api/mcp`);
    }
  });

  it('sem token: 401 com WWW-Authenticate para o cliente achar o OAuth', async () => {
    const r = await tratar(
      new Request(`${ORIGEM}/api/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      }),
    );
    expect(r.status).toBe(401);
    expect(r.headers.get('www-authenticate')).toBe(`Bearer resource_metadata="${ORIGEM}/.well-known/oauth-protected-resource/api/mcp"`);
  });

  it('painel sem cookie de sessão responde 401 no formato da spec 03; o público não pede login', async () => {
    const painel = await tratar(new Request(`${ORIGEM}/api/empresas`));
    expect(painel.status).toBe(401);
    expect((await painel.json()).erro.codigo).toBe('nao_autenticado');

    // Token fora do formato: recusado antes de tocar no banco.
    const publico = await tratar(new Request(`${ORIGEM}/api/publico/c/x`));
    expect(publico.status).toBe(404);
    expect((await publico.json()).erro.codigo).toBe('coleta_inexistente');
  });

  it('rewrite da Vercel: o caminho original vem em __rota, com query e corpo preservados', async () => {
    const reescrita = new Request(`${ORIGEM}/api?__rota=%2Fapi%2Fpublico%2Fc%2Fx&outro=1`, { method: 'POST', body: '{"a":1}' });
    const { restaurarCaminho } = await import('../src/index.js');
    const r = restaurarCaminho(reescrita);
    expect(new URL(r.url).pathname).toBe('/api/publico/c/x');
    expect(new URL(r.url).search).toBe('?outro=1');
    expect(r.method).toBe('POST');
    expect(await r.text()).toBe('{"a":1}');

    const metadata = await tratar(new Request(`${ORIGEM}/api?__rota=/.well-known/oauth-protected-resource/api/mcp`));
    expect(metadata.status).toBe(200);
    expect((await metadata.json()).resource).toBe(`${ORIGEM}/api/mcp`);
  });

  it('prompt do relatório pede dados_relatorio, n e nota da NR-1', () => {
    const p = promptRelatorio('prog-1', 'acao-1');
    expect(p).toContain('`dados_relatorio`');
    expect(p).toContain('programa_id prog-1 e acao_id acao-1');
    expect(p).toContain('NR-1');
    expect(p).toContain('tendência');
  });
});
