/**
 * Chave do limite de envios: sha256(ip + NINHO_IP_SALT + data). O IP nunca é gravado (spec 05).
 * A data (UTC) faz a chave mudar todo dia; a tabela ainda apaga linhas com mais de 24 h.
 */
export async function chaveLimite(ip: string, salt: string, agora = new Date()): Promise<Uint8Array> {
  const dia = agora.toISOString().slice(0, 10);
  const bytes = new TextEncoder().encode(`${ip}|${salt}|${dia}`);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

/** IP do cliente (a Vercel sobrescreve o x-forwarded-for, o que impede forjar). Só usado em memória para a chave acima. */
export function ipDaRequisicao(headers: Headers): string {
  const encaminhado = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return encaminhado || headers.get('x-real-ip') || headers.get('cf-connecting-ip') || 'desconhecido';
}

/** UUID v4 aleatório para o aparelho, quando o navegador não mandou um válido. */
export function novoAparelho(): string {
  return crypto.randomUUID();
}
