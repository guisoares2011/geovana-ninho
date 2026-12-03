import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const chamarApi = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api.ts', async (original) => ({ ...(await original<typeof import('../../lib/api.ts')>()), chamarApi }));

import { ErroApi } from '../../lib/api.ts';
import Consentimento from './Consentimento.tsx';
import { hostDoCliente } from './textos.ts';

const pedido = {
  cliente: { nome: 'Claude', uri: 'https://claude.ai/conectores' },
  email: 'geovana@exemplo.com.br',
  redirecionar: null,
};

/** Simula o backend: GET do pedido e POST da decisão. */
function backend(opcoes: { pedido?: unknown; decisao?: unknown }) {
  chamarApi.mockImplementation((nome: string) => {
    const r = nome === 'autorizacaoOAuth' ? opcoes.pedido : opcoes.decisao;
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  });
}

function montar(busca = '?authorization_id=auth-1') {
  return render(
    <MemoryRouter initialEntries={[`/oauth/consent${busca}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Consentimento />
    </MemoryRouter>,
  );
}

describe('consentimento OAuth', () => {
  const assign = vi.fn();

  beforeEach(() => {
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, configurable: true, writable: true });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('mostra o pedido e, ao permitir, redireciona para o redirect_url', async () => {
    backend({ pedido, decisao: { redirecionar: 'https://claude.ai/api/mcp/auth_callback?code=abc' } });
    montar();

    expect(await screen.findByRole('heading', { name: 'Permitir que Claude acesse o Ninho?' })).toBeInTheDocument();
    expect(screen.getByText('claude.ai')).toBeInTheDocument();
    expect(screen.getByText('Só permita se você acabou de clicar em Conectar no Claude.')).toBeInTheDocument();
    expect(screen.getByText('Conta: geovana@exemplo.com.br')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Permitir' }));
    expect(chamarApi).toHaveBeenCalledWith('decidirOAuth', { params: { id: 'auth-1' }, corpo: { decisao: 'aprovar' } });
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://claude.ai/api/mcp/auth_callback?code=abc'));
  });

  it('recusar também volta ao Claude', async () => {
    backend({ pedido, decisao: { redirecionar: 'https://claude.ai/cb?error=access_denied' } });
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://claude.ai/cb?error=access_denied'));
  });

  it('com acesso já concedido, redireciona direto', async () => {
    backend({ pedido: { ...pedido, redirecionar: 'https://claude.ai/cb?code=x' } });
    montar();
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://claude.ai/cb?code=x'));
    expect(screen.queryByRole('button', { name: 'Permitir' })).not.toBeInTheDocument();
  });

  it('erro ao permitir mostra mensagem e não redireciona', async () => {
    backend({ pedido, decisao: new ErroApi('conflito', 409, 'Não deu para concluir agora. Tente de novo em instantes.') });
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para concluir agora. Tente de novo em instantes.');
    expect(assign).not.toHaveBeenCalled();
  });

  it('pedido inválido ou expirado', async () => {
    backend({ pedido: new ErroApi('nao_encontrado', 404, 'Esse pedido expirou. Volte ao Claude e tente conectar de novo.') });
    montar();
    expect(await screen.findByText('Esse pedido expirou. Volte ao Claude e tente conectar de novo.')).toBeInTheDocument();
  });

  it('sem authorization_id não chama o backend', () => {
    montar('');
    expect(screen.getByRole('heading', { name: 'Pedido não encontrado' })).toBeInTheDocument();
    expect(chamarApi).not.toHaveBeenCalled();
  });

  it('host só para http(s)', () => {
    expect(hostDoCliente('javascript:alert(1)')).toBeNull();
    expect(hostDoCliente('https://claude.ai/x')).toBe('claude.ai');
  });
});
