import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroApi, chamarApi, chamarPublica, definirAoNaoAutenticado } from './api.ts';

function responder(status: number, corpo: unknown) {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })));
}

describe('cliente da api', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('transforma o erro padrão em ErroApi', async () => {
    vi.stubGlobal('fetch', responder(410, { erro: { codigo: 'coleta_fechada', mensagem: 'Esta coleta já foi encerrada.' } }));
    const erro = await chamarPublica('obterFormulario', { params: { token: 'abcDEF2345' } }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect((erro as ErroApi).codigo).toBe('coleta_fechada');
    expect((erro as ErroApi).status).toBe(410);
  });

  it('rejeita resposta fora do contrato', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', responder(200, { coleta: { status: 'talvez' }, perguntas: [] }));
    await expect(chamarPublica('obterFormulario', { params: { token: 'abcDEF2345' } })).rejects.toMatchObject({ codigo: 'erro_interno' });
  });

  it('usa o cookie da mesma origem, sem token, e avisa quando a sessão acaba', async () => {
    const fetch = responder(200, { texto: 'Gere o relatório' });
    vi.stubGlobal('fetch', fetch);
    const r = await chamarApi('pedidoRelatorio', { query: { programaId: 'x' } });
    expect(r.texto).toBe('Gere o relatório');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/api/relatorio/pedido?programaId=x');
    expect(init.credentials).toBe('same-origin');
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();

    const aoExpirar = vi.fn();
    definirAoNaoAutenticado(aoExpirar);
    vi.stubGlobal('fetch', responder(401, { erro: { codigo: 'nao_autenticado', mensagem: 'Entre para continuar.' } }));
    await expect(chamarApi('pedidoRelatorio', { query: { programaId: 'x' } })).rejects.toMatchObject({ codigo: 'nao_autenticado' });
    expect(aoExpirar).toHaveBeenCalledOnce();

    // Senha errada no login não é "sessão expirada".
    aoExpirar.mockClear();
    await expect(chamarApi('entrar', { corpo: { email: 'a@b.com', senha: 'x' } })).rejects.toMatchObject({ codigo: 'nao_autenticado' });
    expect(aoExpirar).not.toHaveBeenCalled();
  });
});
