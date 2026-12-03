import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const oauth = vi.hoisted(() => ({
  obterDetalhes: vi.fn(),
  aprovar: vi.fn(),
  recusar: vi.fn(),
}));
vi.mock('../../lib/auth.tsx', () => ({ oauth }));

import Consentimento from './Consentimento.tsx';
import { hostDoCliente } from './textos.ts';

const detalhes = {
  authorization_id: 'auth-1',
  client: { id: 'c1', name: 'Claude', uri: 'https://claude.ai/conectores', logo_uri: '' },
  user: { id: 'u1', email: 'geovana@exemplo.com.br' },
  scope: 'openid',
};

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
    oauth.obterDetalhes.mockResolvedValue({ data: detalhes, error: null });
    oauth.aprovar.mockResolvedValue({ data: { redirect_url: 'https://claude.ai/api/mcp/auth_callback?code=abc' }, error: null });
    montar();

    expect(await screen.findByRole('heading', { name: 'Permitir que Claude acesse o Ninho?' })).toBeInTheDocument();
    expect(screen.getByText('claude.ai')).toBeInTheDocument();
    expect(screen.getByText('Só permita se você acabou de clicar em Conectar no Claude.')).toBeInTheDocument();
    expect(screen.getByText('Conta: geovana@exemplo.com.br')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Permitir' }));
    expect(oauth.aprovar).toHaveBeenCalledWith('auth-1');
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://claude.ai/api/mcp/auth_callback?code=abc'));
  });

  it('recusar também volta ao Claude', async () => {
    oauth.obterDetalhes.mockResolvedValue({ data: detalhes, error: null });
    oauth.recusar.mockResolvedValue({ data: { redirect_url: 'https://claude.ai/cb?error=access_denied' }, error: null });
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://claude.ai/cb?error=access_denied'));
  });

  it('com acesso já concedido, redireciona direto', async () => {
    oauth.obterDetalhes.mockResolvedValue({ data: { ...detalhes, redirect_url: 'https://claude.ai/cb?code=x' }, error: null });
    montar();
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://claude.ai/cb?code=x'));
    expect(screen.queryByRole('button', { name: 'Permitir' })).not.toBeInTheDocument();
  });

  it('erro ao permitir mostra mensagem e não redireciona', async () => {
    oauth.obterDetalhes.mockResolvedValue({ data: detalhes, error: null });
    oauth.aprovar.mockResolvedValue({ data: null, error: { code: 'x' } });
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Permitir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para concluir agora. Tente de novo em instantes.');
    expect(assign).not.toHaveBeenCalled();
  });

  it('pedido inválido ou expirado', async () => {
    oauth.obterDetalhes.mockResolvedValue({ data: null, error: { code: 'not_found' } });
    montar();
    expect(await screen.findByText('Esse pedido expirou. Volte ao Claude e tente conectar de novo.')).toBeInTheDocument();
  });

  it('sem authorization_id não chama o Supabase', () => {
    montar('');
    expect(screen.getByRole('heading', { name: 'Pedido não encontrado' })).toBeInTheDocument();
    expect(oauth.obterDetalhes).not.toHaveBeenCalled();
  });

  it('host só para http(s)', () => {
    expect(hostDoCliente('javascript:alert(1)')).toBeNull();
    expect(hostDoCliente('https://claude.ai/x')).toBe('claude.ai');
  });
});
