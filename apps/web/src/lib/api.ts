/**
 * Cliente HTTP tipado do backend do Ninho: painel em `/api` e formulário público em `/api/publico`,
 * na mesma origem do front (Vercel Function; localmente, o proxy do Vite).
 *
 * A sessão é um cookie httpOnly que o navegador manda sozinho (mesma origem); o front nunca vê token
 * nem fala com o Supabase (decisão de 03/12/2026).
 */
import {
  CodigoErro,
  ROTAS_API,
  ROTAS_PUBLICAS,
  RespostaErro,
  montarCaminho,
  type CorpoDe,
  type NomeRotaApi,
  type RespostaDe,
  type Rota,
} from '@ninho/shared';

const PREFIXO = { api: '/api', publico: '/api/publico' } as const;

export class ErroApi extends Error {
  constructor(
    public readonly codigo: CodigoErro,
    public readonly status: number,
    mensagem: string,
    public readonly campos?: Record<string, string[]>,
  ) {
    super(mensagem);
    this.name = 'ErroApi';
  }

  get mensagem(): string {
    return this.message;
  }
}

let aoNaoAutenticado: () => void = () => undefined;

/** O provedor de sessão registra o que fazer quando o backend responde 401 (sessão vencida ou encerrada). */
export function definirAoNaoAutenticado(fn: () => void): void {
  aoNaoAutenticado = fn;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export type OpcoesChamada<R extends Rota> = {
  params?: Record<string, string>;
  query?: Query;
  corpo?: CorpoDe<R>;
  sinal?: AbortSignal;
};

function montarUrl(destino: keyof typeof PREFIXO, caminho: string, query?: Query): string {
  const url = `${PREFIXO[destino]}${caminho}`;
  if (!query) return url;
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(query)) {
    if (valor !== undefined && valor !== null && valor !== '') busca.set(chave, String(valor));
  }
  const texto = busca.toString();
  return texto ? `${url}?${texto}` : url;
}

async function lerErro(resposta: Response): Promise<ErroApi> {
  try {
    const json: unknown = await resposta.json();
    const erro = RespostaErro.safeParse(json);
    if (erro.success) {
      return new ErroApi(erro.data.erro.codigo, resposta.status, erro.data.erro.mensagem, erro.data.erro.campos);
    }
  } catch {
    // corpo não é JSON
  }
  if (resposta.status === 401) return new ErroApi('nao_autenticado', 401, 'Sua sessão expirou. Entre de novo.');
  return new ErroApi('erro_interno', resposta.status, 'Não foi possível concluir agora. Tente de novo em instantes.');
}

async function executar(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ErroApi('erro_interno', 0, 'Sem conexão com o Ninho. Confira a internet e tente de novo.');
  }
}

async function interpretar<R extends Rota>(rota: R, resposta: Response): Promise<RespostaDe<R>> {
  if (!rota.resposta || resposta.status === 204) return undefined as RespostaDe<R>;
  const json: unknown = await resposta.json();
  const lido = rota.resposta.safeParse(json);
  if (!lido.success) {
    console.error('Resposta fora do contrato', rota.caminho, lido.error.issues);
    throw new ErroApi('erro_interno', resposta.status, 'O servidor respondeu num formato inesperado.');
  }
  return lido.data as RespostaDe<R>;
}

/** Chama uma rota do painel, da sessão ou do consentimento OAuth em `/api`, com o cookie de sessão. */
export async function chamarApi<N extends NomeRotaApi>(
  nome: N,
  opcoes: OpcoesChamada<(typeof ROTAS_API)[N]> = {},
): Promise<RespostaDe<(typeof ROTAS_API)[N]>> {
  const rota = ROTAS_API[nome] as (typeof ROTAS_API)[N];
  const headers: Record<string, string> = {};
  if (opcoes.corpo !== undefined) headers['Content-Type'] = 'application/json';
  const resposta = await executar(montarUrl('api', montarCaminho(rota.caminho, opcoes.params), opcoes.query), {
    method: rota.metodo,
    headers,
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
    signal: opcoes.sinal,
    credentials: 'same-origin',
  });
  if (!resposta.ok) {
    const erro = await lerErro(resposta);
    if (erro.codigo === 'nao_autenticado' && nome !== 'entrar') aoNaoAutenticado();
    throw erro;
  }
  return interpretar(rota, resposta);
}

/** Baixa o QR code de uma coleta (imagem) com o cookie de sessão. */
export async function baixarQr(coletaId: string, formato: 'png' | 'svg', tamanho = 512): Promise<Blob> {
  const caminho = montarCaminho(ROTAS_API.qrColeta.caminho, { id: coletaId });
  const resposta = await executar(montarUrl('api', caminho, { formato, tamanho }), { credentials: 'same-origin' });
  if (!resposta.ok) {
    const erro = await lerErro(resposta);
    if (erro.codigo === 'nao_autenticado') aoNaoAutenticado();
    throw erro;
  }
  return resposta.blob();
}

type NomeRotaPublica = keyof typeof ROTAS_PUBLICAS;

/** Chama uma rota do formulário público (sem login). */
export async function chamarPublica<N extends NomeRotaPublica>(
  nome: N,
  opcoes: OpcoesChamada<(typeof ROTAS_PUBLICAS)[N]> = {},
): Promise<RespostaDe<(typeof ROTAS_PUBLICAS)[N]>> {
  const rota = ROTAS_PUBLICAS[nome] as (typeof ROTAS_PUBLICAS)[N];
  const headers: Record<string, string> = {};
  if (opcoes.corpo !== undefined) headers['Content-Type'] = 'application/json';
  const resposta = await executar(montarUrl('publico', montarCaminho(rota.caminho, opcoes.params), opcoes.query), {
    method: rota.metodo,
    headers,
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
    signal: opcoes.sinal,
  });
  if (!resposta.ok) throw await lerErro(resposta);
  return interpretar(rota, resposta);
}

export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof ErroApi) return erro.mensagem;
  return 'Algo não saiu como esperado. Tente de novo.';
}
