import { type CodigoErro, STATUS_HTTP } from './contratos.js';

const MENSAGENS_PADRAO: Record<CodigoErro, string> = {
  entrada_invalida: 'Confira os dados enviados.',
  nao_autenticado: 'Entre de novo para continuar.',
  sem_permissao: 'Você não tem acesso a este item.',
  nao_encontrado: 'Não encontramos o que você procurou.',
  coleta_inexistente: 'Não encontramos este formulário. Confira o link.',
  conflito: 'Essa mudança conflita com o que já existe.',
  coleta_fechada: 'Esta coleta já foi encerrada.',
  coleta_agendada: 'Este formulário ainda não está aberto.',
  muitas_requisicoes: 'Muitos envios em pouco tempo. Tente de novo em alguns minutos.',
  erro_interno: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
};

/** Erro de regra com código da spec 03. A mensagem é sempre nossa, nunca do banco. */
export class ErroNinho extends Error {
  constructor(
    readonly codigo: CodigoErro,
    mensagem?: string,
    readonly campos?: Record<string, string[]>,
  ) {
    super(mensagem ?? MENSAGENS_PADRAO[codigo]);
  }

  get status(): number {
    return STATUS_HTTP[this.codigo];
  }

  corpo() {
    return { erro: { codigo: this.codigo, mensagem: this.message, ...(this.campos ? { campos: this.campos } : {}) } };
  }
}

const CODIGOS = new Set(Object.keys(MENSAGENS_PADRAO));

type ErroPg = { code?: string; message?: string; detail?: string; constraint_name?: string };

/**
 * Traduz qualquer erro para ErroNinho. Erros de regra do banco chegam como `ninho:<codigo>` com a mensagem
 * pública no DETAIL (ver migração 0001). Outros erros do Postgres viram mensagens genéricas, sem detalhe interno.
 */
export function paraErroNinho(e: unknown): ErroNinho {
  if (e instanceof ErroNinho) return e;
  const pg = e as ErroPg;
  const msg = typeof pg?.message === 'string' ? pg.message : '';
  if (msg.startsWith('ninho:')) {
    const codigo = msg.slice('ninho:'.length).trim();
    if (CODIGOS.has(codigo)) return new ErroNinho(codigo as CodigoErro, pg.detail || undefined);
  }
  switch (pg?.code) {
    case '23505':
      return new ErroNinho('conflito', 'Já existe um item com esses dados.');
    case '23503':
      return new ErroNinho('conflito', 'Este item está ligado a outros e não pode ser alterado assim.');
    case '23514':
    case '22P02':
    case '22007':
    case '22008':
    case '22003':
      return new ErroNinho('entrada_invalida');
  }
  return new ErroNinho('erro_interno');
}

/** Log sem dados pessoais: só rota, código e mensagem técnica. */
export function registrarErro(rota: string, e: unknown) {
  const pg = e as ErroPg;
  console.error(JSON.stringify({ rota, codigo: pg?.code ?? null, erro: pg?.message ?? String(e) }));
}
