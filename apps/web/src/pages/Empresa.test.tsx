import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AbasEmpresa } from './Empresa.tsx';

function Onde() {
  const local = useLocation();
  return <p data-testid="onde">{local.pathname + local.search}</p>;
}

function montar(inicial: string) {
  return render(
    <MemoryRouter initialEntries={[inicial]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route
          path="/empresas/:id/*"
          element={
            <>
              <AbasEmpresa empresaId="e1" busca="?programa=p1" />
              <Onde />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('abas da empresa', () => {
  it('Resultados é a aba padrão', () => {
    montar('/empresas/e1?programa=p1');
    expect(screen.getByRole('link', { name: 'Resultados' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Ações' })).not.toHaveAttribute('aria-current');
  });

  it('troca para Ações mantendo o programa escolhido', async () => {
    montar('/empresas/e1?programa=p1');
    await userEvent.click(screen.getByRole('link', { name: 'Ações' }));
    expect(screen.getByTestId('onde')).toHaveTextContent('/empresas/e1/acoes?programa=p1');
    expect(screen.getByRole('link', { name: 'Ações' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Resultados' })).not.toHaveAttribute('aria-current');
  });
});
