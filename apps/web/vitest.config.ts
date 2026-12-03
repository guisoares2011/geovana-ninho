import { defineConfig } from 'vitest/config';

// Separado do vite.config.ts: o Vitest 2 usa o Vite 5 internamente, e o build usa o Vite 6.
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
