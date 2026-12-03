import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O backend roda com `npm run dev:api` (porta 8787). Em produção, a Vercel Function atende /api na mesma origem.
// `changeOrigin: false` mantém o Host do navegador, como na Vercel: a checagem de origem (CSRF) e o link de
// acesso por e-mail dependem dele.
const API_LOCAL = { target: 'http://localhost:8787', changeOrigin: false };

// A divisão de pacotes vem dos `lazy()` em src/main.tsx: a página pública (/r/:token)
// não carrega Recharts nem as telas do painel.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': API_LOCAL,
      '/.well-known/oauth-protected-resource': API_LOCAL,
    },
  },
  build: {
    target: 'es2020',
    // O pacote do painel inclui o Recharts (~550 kB); ele só carrega depois do login.
    chunkSizeWarningLimit: 800,
  },
});
