import { describe, expect, it } from 'vitest';
import { caminhoSeguro } from './auth.tsx';

describe('caminhoSeguro (next do login)', () => {
  it.each([
    ['/oauth/consent?authorization_id=1', true],
    ['/', true],
    ['//malicioso.com', false],
    ['https://malicioso.com', false],
    ['/\\malicioso.com', false],
    [null, false],
  ])('%s → %s', (caminho, esperado) => {
    expect(caminhoSeguro(caminho)).toBe(esperado);
  });
});
