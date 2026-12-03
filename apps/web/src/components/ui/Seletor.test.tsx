import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Seletor } from './Seletor.tsx';

function abrir() {
  const gatilho = screen.getByRole('combobox');
  gatilho.focus();
  fireEvent.keyDown(gatilho, { key: 'ArrowDown' });
  return gatilho;
}

function escolher(nome: string) {
  const opcao = screen.getByRole('option', { name: nome });
  opcao.focus();
  fireEvent.keyDown(opcao, { key: 'Enter' });
}

describe('Seletor', () => {
  const opcoes = [
    { valor: '', rotulo: 'Todas' },
    { valor: 'hex', rotulo: 'Hexagon' },
    { valor: 'fuse', rotulo: 'fuse' },
  ];

  it('mostra o rótulo do valor e devolve o valor escolhido', () => {
    const aoMudar = vi.fn();
    render(<Seletor aria-label="Empresa" valor="hex" aoMudar={aoMudar} opcoes={opcoes} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Hexagon');
    abrir();
    escolher('fuse');
    expect(aoMudar).toHaveBeenCalledWith('fuse');
  });

  it('aceita opção de valor vazio (o Radix não aceita "" direto)', () => {
    function Teste() {
      const [v, setV] = useState('hex');
      return <Seletor aria-label="Empresa" valor={v} aoMudar={setV} opcoes={opcoes} />;
    }
    render(<Teste />);
    abrir();
    escolher('Todas');
    expect(screen.getByRole('combobox')).toHaveTextContent('Todas');
  });

  it('sem opção vazia, valor "" mostra o placeholder', () => {
    render(<Seletor aria-label="Formulário" valor="" aoMudar={() => {}} placeholder="Escolha um formulário" opcoes={opcoes.slice(1)} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Escolha um formulário');
  });

  it('desabilitado não abre', () => {
    render(<Seletor aria-label="Sentido" valor="hex" disabled aoMudar={() => {}} opcoes={opcoes} />);
    expect(abrir()).toBeDisabled();
    expect(screen.queryByRole('option')).toBeNull();
  });
});
