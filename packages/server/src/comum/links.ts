import { urlPublica } from './ambiente.js';

/** Link público da coleta (spec 05): https://ninho.geovanagrassmann.com.br/r/<token>. */
export function linkColeta(token: string): string {
  return `${urlPublica()}/r/${token}`;
}
