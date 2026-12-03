import { describe, expect, it } from 'vitest';
import { isoParaLocal, localParaIso, percentual } from './formato.ts';

describe('formatação', () => {
  it('percentual inteiro com sinal', () => {
    expect(percentual(-0.364, true)).toBe('−36%');
    expect(percentual(0.125, true)).toBe('+13%');
    expect(percentual(null)).toBe('—');
  });

  it('converte horário de Brasília e UTC nos dois sentidos', () => {
    expect(isoParaLocal('2026-12-07T17:30:00Z')).toBe('2026-12-07T14:30');
    expect(localParaIso('2026-12-07T14:30')).toBe('2026-12-07T17:30:00.000Z');
  });
});
