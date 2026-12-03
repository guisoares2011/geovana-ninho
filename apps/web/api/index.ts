/**
 * Vercel Function única do Ninho (Node.js). O vercel.json reescreve `/api/*` e `/.well-known/oauth-protected-resource/*`
 * para cá, com o caminho original no parâmetro `__rota`. As regras ficam em packages/server (spec 01).
 */
import { tratar } from '../../../packages/server/src/index.js';

export const GET = tratar;
export const POST = tratar;
export const PUT = tratar;
export const PATCH = tratar;
export const DELETE = tratar;
export const OPTIONS = tratar;
