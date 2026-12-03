import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AntesDepois, Recorte } from '@ninho/shared';
import { AntesDepoisLista, BarrasRecorte } from './Graficos.tsx';
import { ResultadoProtegido } from '../ui/Basicos.tsx';

const metrica = { chave: 'estresse_agora', nome: 'Estresse percebido agora', sentido: 'menor_melhor' as const, minimo: 0, maximo: 10 };

describe('resultado protegido', () => {
  it('mostra o aviso padrão de supressão', () => {
    render(<ResultadoProtegido />);
    expect(screen.getByRole('note')).toHaveTextContent('Menos de 5 respostas: resultado protegido');
  });

  it('antes e depois com um lado suprimido não mostra número nem variação', () => {
    const item: AntesDepois = {
      metrica,
      antes: { n: null, media: null, suprimido: true },
      depois: { n: 6, media: 4.2, suprimido: false },
      variacao: null,
      melhora: null,
      pareado: null,
    };
    render(<AntesDepoisLista itens={[item]} />);
    expect(screen.getByRole('note')).toHaveTextContent('Menos de 5 respostas: resultado protegido');
    expect(screen.queryByText(/4,2/)).not.toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('antes e depois completo mostra médias, n e variação inteira', () => {
    const item: AntesDepois = {
      metrica,
      antes: { n: 8, media: 6.4, suprimido: false },
      depois: { n: 8, media: 4.1, suprimido: false },
      variacao: -0.36,
      melhora: true,
      pareado: null,
    };
    render(<AntesDepoisLista itens={[item]} />);
    expect(screen.getByText('−36%')).toBeInTheDocument();
    expect(screen.getByText(/Antes: 6,4 \(n = 8\)/)).toBeInTheDocument();
    expect(screen.getByText(/Comparação não pareada/)).toBeInTheDocument();
  });

  it('recorte suprimido some inteiro', () => {
    const recorte: Recorte = {
      pergunta: { id: '6f1c9c1e-0f7b-4a0e-9a31-2b7c8f0d4e11', texto: 'Área' },
      metrica,
      suprimido: true,
      grupos: [],
    };
    render(<BarrasRecorte dados={recorte} />);
    expect(screen.getByRole('note')).toHaveTextContent('Recorte protegido');
  });
});
