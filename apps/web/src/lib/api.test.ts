import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroApi, chamarApi, chamarPublica, definirProvedorDeToken } from './api.ts';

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

  it('manda o JWT na api e sem sessão não chama o servidor', async () => {
    const fetch = responder(200, { texto: 'Gere o relatório' });
    vi.stubGlobal('fetch', fetch);
    definirProvedorDeToken(async () => null);
    await expect(chamarApi('pedidoRelatorio', { query: { programaId: 'x' } })).rejects.toMatchObject({ codigo: 'nao_autenticado' });
    expect(fetch).not.toHaveBeenCalled();

    definirProvedorDeToken(async () => 'jwt-de-teste');
    const r = await chamarApi('pedidoRelatorio', { query: { programaId: 'x' } });
    expect(r.texto).toBe('Gere o relatório');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/api/relatorio/pedido?programaId=x');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-de-teste');
  });
});
