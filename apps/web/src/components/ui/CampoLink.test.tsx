import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampoLink } from './CampoLink.tsx';

describe('CampoLink', () => {
  const writeText = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    writeText.mockClear();
  });

  it('copia o link e troca Copiar por Copiado, voltando depois de 2 s', async () => {
    const url = 'https://ninho.geovanagrassmann.com.br/r/abcDEF2345';
    render(<CampoLink url={url} />);
    expect(screen.getByText(url)).toBeInTheDocument();

    const botao = screen.getByRole('button', { name: 'Copiar' });
    await act(async () => {
      fireEvent.click(botao);
    });

    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole('button', { name: /Copiado/ })).toHaveAttribute('data-copiado', 'true');
    expect(screen.getByText('Link copiado')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.getByRole('button', { name: 'Copiar' })).toBeInTheDocument();
  });
});
