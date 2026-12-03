import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { EfeitoMedio, Encontro, ResultadoColeta } from '@ninho/shared';
import { CORES, corVariacao } from './Graficos.tsx';
import { MatrizEncontros, NotaEfeito, ResultadoDaColeta, TextoEfeito } from './Panoramas.tsx';

const metrica = { chave: 'estresse_agora', nome: 'Estresse percebido agora', sentido: 'menor_melhor' as const, minimo: 0, maximo: 10 };
const efeito = (e: Partial<EfeitoMedio>): EfeitoMedio => ({ metrica, variacao: -0.3, melhora: true, acoes: 3, total: 3, ...e });

describe('efeito médio por encontro', () => {
  it('mostra a variação e quantos encontros entraram', () => {
    render(<TextoEfeito efeito={efeito({ acoes: 3, total: 4 })} />);
    expect(screen.getByText('−30%')).toBeInTheDocument();
    expect(screen.getByText('3 de 4 encontros')).toBeInTheDocument();
  });

  it('explica o encontro que ficou de fora por proteção', () => {
    render(<NotaEfeito efeito={efeito({ acoes: 3, total: 4 })} minimo={5} />);
    expect(screen.getByText(/A média usa 3 de 4 encontros. Um ficou de fora/)).toBeInTheDocument();
  });

  it('protegido em todos os encontros não mostra número', () => {
    render(<TextoEfeito efeito={efeito({ variacao: null, melhora: null, acoes: 0, total: 2 })} />);
    expect(screen.getByText('Protegido em todos os encontros')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('variação que aparece como 0% fica neutra', () => {
    expect(corVariacao(false, 0.004)).toBe(CORES.petroleo);
    expect(corVariacao(false, -0.12)).toBe(CORES.piora);
    expect(corVariacao(true, -0.12)).toBe(CORES.depois);
  });
});

describe('matriz de encontros', () => {
  it('encontro com pós protegido mostra "protegido" e não a variação', () => {
    const encontros: Encontro[] = [
      {
        acao: { id: '00000000-0000-4000-8000-000000000001', nome: 'Encontro Pausa', inicio: null },
        liberado: true,
        metricas: [
          { metrica, antes: { n: 10, media: 7, suprimido: false }, depois: { n: null, media: null, suprimido: true }, variacao: null, melhora: null, pareado: null },
        ],
      },
    ];
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MatrizEncontros encontros={encontros} metricas={[efeito({ variacao: null, melhora: null, acoes: 0, total: 1 })]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('protegido')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Encontro Pausa' })).toHaveAttribute('href', '/acoes/00000000-0000-4000-8000-000000000001');
  });
});

describe('resultado da coleta fechada', () => {
  it('métrica protegida não mostra média nem n', () => {
    const resultado: ResultadoColeta = {
      metricas: [{ metrica, n: null, media: null, mediana: null, min: null, max: null, suprimido: true }],
      praticas: [],
      recortes: [],
      falas: null,
    };
    render(<ResultadoDaColeta resultado={resultado} minimo={5} />);
    expect(screen.getByText('protegido')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('Menos de 5 respostas: resultado protegido');
  });
});
