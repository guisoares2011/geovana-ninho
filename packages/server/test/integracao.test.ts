/**
 * Integração com o Supabase local (`supabase start`) e a API local (`npm run dev:api`).
 * Roda só com NINHO_INTEGRACAO=1: `NINHO_INTEGRACAO=1 npm test -w @ninho/server`.
 */
import postgres from 'postgres';
import { describe, expect, it } from 'vitest';

const ATIVO = process.env.NINHO_INTEGRACAO === '1';
const API = process.env.NINHO_TESTE_API ?? 'http://127.0.0.1:8787';
const DB = process.env.NINHO_TESTE_DB ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

const ORIGEM = new URL(API).origin;

/** Entra pelo backend (como o painel) e devolve o cabeçalho Cookie da sessão. */
async function login(): Promise<string> {
  const r = await fetch(`${API}/api/sessao/entrar`, {
    method: 'POST',
    headers: { origin: ORIGEM, 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'geovana@ninho.local', senha: 'ninho-dev-123' }),
  });
  expect(r.status).toBe(200);
  const cookies = r.headers.getSetCookie();
  expect(cookies.every((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c))).toBe(true);
  return cookies.map((c) => c.split(';')[0]).join('; ');
}

describe.skipIf(!ATIVO)('integração com Supabase local', () => {
  it('limite de 20 envios por hora por coleta e IP, e nenhum IP gravado', { timeout: 60_000 }, async () => {
    const sql = postgres(DB, { max: 1 });
    try {
      const cookie = await login();
      const api = (caminho: string, init: RequestInit = {}) =>
        fetch(`${API}/api${caminho}`, {
          ...init,
          headers: { cookie, origin: ORIGEM, 'content-type': 'application/json', ...(init.headers ?? {}) },
        }).then((r) => r.json());

      const modelos = await api('/formularios?modelo=true');
      const pre = modelos.itens.find((f: { nome: string }) => f.nome === 'Pré-encontro');
      const acoes = await api('/acoes?momento=proximas');
      const acao = acoes.itens[0];
      const coleta = await api(`/acoes/${acao.id}/coletas`, {
        method: 'POST',
        body: JSON.stringify({ formularioId: pre.id, momento: 'pulso', abreEm: new Date(Date.now() - 60_000).toISOString() }),
      });
      const pub = await fetch(`${API}/api/publico/c/${coleta.token}`).then((r) => r.json());
      const itens = pub.perguntas.map((q: { id: string }) => ({ perguntaId: q.id, valorNum: 5 }));
      const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

      const status: number[] = [];
      for (let i = 0; i < 21; i++) {
        const r = await fetch(`${API}/api/publico/c/${coleta.token}/respostas`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
          body: JSON.stringify({ itens }),
        });
        status.push(r.status);
        await r.body?.cancel();
      }
      expect(status.slice(0, 20).every((s) => s === 201)).toBe(true);
      expect(status[20]).toBe(429);

      const [linha] = await sql`select count(*)::int as n from ninho.limite_envios l where encode(l.chave, 'escape') like ${'%' + ip + '%'}`;
      expect(linha?.n).toBe(0);
      const [resp] = await sql`select count(*)::int as n from ninho.respostas r where r::text like ${'%' + ip + '%'}`;
      expect(resp?.n).toBe(0);
    } finally {
      await sql.end();
    }
  });
});
