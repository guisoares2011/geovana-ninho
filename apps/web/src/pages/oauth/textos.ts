/** Textos da tela de consentimento OAuth (puro, sem React nem Supabase). */
export function textosConsentimento(nomeCliente: string | null | undefined) {
  return {
    titulo: `Permitir que ${nomeCliente || 'este aplicativo'} acesse o Ninho?`,
    intro: 'Ao permitir, ele poderá consultar o Ninho em seu nome:',
    itens: [
      'Ler os dados agregados das empresas interagentes: ações, coletas, adesão e resultados.',
      'Nunca vê respostas individuais: só números somados, sempre com o mínimo de respostas do programa.',
      'Somente leitura: pelo Claude não dá para criar, mudar nem apagar nada.',
    ],
  };
}

/** Com registro dinâmico de clientes, qualquer app pode se registrar como "Claude": a usuária precisa ter iniciado o pedido. */
export const AVISO_CONSENTIMENTO = 'Só permita se você acabou de clicar em Conectar no Claude.';

export const ERRO_CONSENTIMENTO = 'Não deu para concluir agora. Tente de novo em instantes.';
export const PEDIDO_EXPIRADO = 'Esse pedido expirou. Volte ao Claude e tente conectar de novo.';

/** Host (ex.: "claude.ai") do site do cliente OAuth; null se vazio, inválido ou não http(s). */
export function hostDoCliente(uri: string | null | undefined): string | null {
  if (!uri) return null;
  try {
    const url = new URL(uri);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.host : null;
  } catch {
    return null;
  }
}
