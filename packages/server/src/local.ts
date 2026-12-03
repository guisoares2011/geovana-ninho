/**
 * Servidor local do backend (desenvolvimento). O Vite repassa `/api` e `/.well-known` para cá (apps/web/vite.config.ts).
 * Rode com `npm run dev:api` na raiz; as variáveis vêm de packages/server/.env.
 */
import { serve } from '@hono/node-server';
import { tratar } from './index.js';

const porta = Number(process.env.PORT ?? 8787);
serve({ fetch: tratar, port: porta }, () => console.log(`API do Ninho em http://localhost:${porta}`));
