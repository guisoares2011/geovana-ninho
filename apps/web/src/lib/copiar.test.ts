import { afterEach, describe, expect, it, vi } from 'vitest';
import { copiarTextoQueVaiChegar } from './copiar.ts';

const original = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard');

function areaFalsa(area: Partial<Clipboard>) {
  Object.defineProperty(globalThis.navigator, 'clipboard', { value: area, configurable: true });
}

afterEach(() => {
  if (original) Object.defineProperty(globalThis.navigator, 'clipboard', original);
  vi.unstubAllGlobals();
});

describe('copiar texto que vai chegar', () => {
  it('começa a cópia na hora, com o texto ainda chegando (ClipboardItem)', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    areaFalsa({ write, writeText });
    vi.stubGlobal('ClipboardItem', class {
      constructor(public itens: Record<string, Promise<Blob>>) {}
    });
    let soltar: (t: string) => void = () => {};
    const texto = new Promise<string>((r) => (soltar = r));
    const copia = copiarTextoQueVaiChegar(texto);
    expect(write).toHaveBeenCalledTimes(1); // chamado antes de o texto chegar
    soltar('pedido');
    await copia;
    expect(writeText).not.toHaveBeenCalled();
  });

  it('sem ClipboardItem, usa writeText depois que o texto chega', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    areaFalsa({ writeText });
    vi.stubGlobal('ClipboardItem', undefined);
    await copiarTextoQueVaiChegar(Promise.resolve('pedido'));
    expect(writeText).toHaveBeenCalledWith('pedido');
  });

  it('cópia recusada vira erro, para a tela mostrar o texto', async () => {
    areaFalsa({ writeText: vi.fn().mockRejectedValue(new DOMException('negado', 'NotAllowedError')) });
    vi.stubGlobal('ClipboardItem', undefined);
    await expect(copiarTextoQueVaiChegar(Promise.resolve('pedido'))).rejects.toThrow('negado');
  });
});
