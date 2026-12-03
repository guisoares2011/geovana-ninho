import { beforeEach, describe, expect, it } from 'vitest';
import { tratar } from '../src/index.js';

const ORIGEM = 'https://ninho.exemplo.com.br';

beforeEach(() => {
  process.env.NINHO_PUBLIC_URL = ORIGEM;
  // Endereço inválido de propósito: nenhum destes testes pode chegar ao Supabase Auth.
  process.env.SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_ANON_KEY = 'anon';
  delete process.env.NINHO_ORIGENS_EXTRAS;
});

const json = { 'content-type': 'application/json' };

describe('sessão em cookie (padrão do Sabiá)', () => {
  it('sem cookie: GET /api/sessao responde usuaria null, sem cache', async () => {
    const r = await tratar(new Request(`${ORIGEM}/api/sessao`));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuaria: null });
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('sem cookie: painel e consentimento OAuth respondem 401', async () => {
    for (const caminho of ['/api/empresas', '/api/oauth/autorizacoes/abc']) {
      const r = await tratar(new Request(`${ORIGEM}${caminho}`));
      expect(r.status, caminho).toBe(401);
      expect((await r.json()).erro.codigo).toBe('nao_autenticado');
    }
  });

  it('Bearer não vale no painel: só o cookie de sessão', async () => {
    const r = await tratar(new Request(`${ORIGEM}/api/empresas`, { headers: { authorization: 'Bearer qualquer' } }));
    expect(r.status).toBe(401);
  });

  it('CSRF: pedido que muda algo sem Origin ou de outra origem é recusado antes do login', async () => {
    const casos: [string, Record<string, string>][] = [
      ['/api/sessao/entrar', {}],
      ['/api/sessao/entrar', { origin: 'https://malicioso.example' }],
      ['/api/sessao/sair', { origin: 'null' }],
      ['/api/empresas', { origin: 'https://malicioso.example' }],
      ['/api/oauth/autorizacoes/abc/decisao', { origin: 'https://malicioso.example' }],
    ];
    for (const [caminho, headers] of casos) {
      const r = await tratar(
        new Request(`${ORIGEM}${caminho}`, {
          method: 'POST',
          headers: { ...json, ...headers },
          body: JSON.stringify({ email: 'a@b.com', senha: 'x', nome: 'x', decisao: 'aprovar' }),
        }),
      );
      expect(r.status, `${caminho} ${JSON.stringify(headers)}`).toBe(403);
      expect((await r.json()).erro.codigo).toBe('sem_permissao');
    }
  });

  it('da mesma origem, o pedido passa pelo CSRF e segue para a validação', async () => {
    const r = await tratar(
      new Request(`${ORIGEM}/api/sessao/entrar`, { method: 'POST', headers: { ...json, origin: ORIGEM }, body: '{"email":"não é e-mail"}' }),
    );
    expect(r.status).toBe(400);
    expect((await r.json()).erro.codigo).toBe('entrada_invalida');
  });

  it('pedir link só aceita próximo caminho interno', async () => {
    const r = await tratar(
      new Request(`${ORIGEM}/api/sessao/link`, {
        method: 'POST',
        headers: { ...json, origin: ORIGEM },
        body: JSON.stringify({ email: 'geovana@exemplo.com.br', proximo: '//malicioso.example' }),
      }),
    );
    expect(r.status).toBe(400);
  });

  it('link mágico sem código volta ao login com erro, e nunca para fora do Ninho', async () => {
    const r = await tratar(new Request(`${ORIGEM}/api/sessao/confirmar?next=${encodeURIComponent('//malicioso.example')}`));
    expect(r.status).toBe(303);
    expect(r.headers.get('location')).toBe(`/entrar?erro=link&next=${encodeURIComponent('/')}`);
  });
});
