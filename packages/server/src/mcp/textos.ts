/** Textos que o Claude lê: regras de leitura, prompt do relatório e guia de linguagem (spec 07). */

export const REGRA_SUPRESSAO =
  'Valores com "suprimido": true vêm de grupos com menos respostas que o mínimo do programa (nunca menos de 5): ' +
  'não estime, não deduza por subtração e não diga quantas pessoas responderam. Cite o n junto de cada número.';

export const AVISO_FALAS =
  'Falas anônimas, embaralhadas e sem data. Cite só trechos que não identifiquem ninguém (sem nomes, cargos, áreas pequenas ' +
  'ou detalhes pessoais). Se uma fala puder identificar alguém, resuma a ideia em vez de citar.';

export function promptRelatorio(programaId: string, acaoId?: string) {
  const ids = acaoId ? `programa_id ${programaId} e acao_id ${acaoId}` : `programa_id ${programaId}`;
  return (
    `Chame \`dados_relatorio\` com ${ids} e escreva o relatório na estrutura: ` +
    '1) Empresa interagente e o que foi feito; 2) Adesão; 3) Resultados por métrica, com antes, depois, variação e n; ' +
    '4) O que o time disse; 5) Leitura e recomendações para o próximo ciclo; 6) Nota de cuidado. ' +
    'Use a voz da Geovana: "empresa interagente", "Vivência [Palavra]", "dores que atende", sem prometer conformidade com a NR-1. ' +
    'Com n entre 5 e 30, fale em tendência. Não estime valores suprimidos e não cite falas que possam identificar alguém. ' +
    'Leia o recurso ninho://guia-de-linguagem antes de escrever.'
  );
}

export const GUIA_DE_LINGUAGEM = `# Guia de linguagem do Ninho

Regras de voz do design system da Geovana Grassmann para relatórios e textos sobre as ações nas empresas.

## Voz
- Texto objetivo, com começo, meio e fim.
- Não comece com pergunta.
- Sem frases de efeito, sem ponto de exclamação e sem emoji.
- Concreto: diga o que foi feito, quando, com quantas pessoas e o que mudou.
- Primeira pessoa (a Geovana fala: "conduzi", "observei", "recomendo").
- Responsável: promoção de saúde e prevenção, complementar. Nada de diagnóstico nem promessa de cura.

## Vocabulário
- "Empresa interagente", nunca "cliente" ou "paciente".
- Ações com o nome que a Geovana dá: "Encontro Nutrir", "Vivência Integração" ("Vivência [Palavra]").
- "Dores que atende" para os problemas que o programa trabalha.

## Números
- Todo número vem com o n ("estresse médio caiu de 7,0 para 4,4, n = 11").
- Percentuais arredondados ao inteiro. Com n entre 5 e 30, fale em tendência, sem "estatisticamente significativo".
- Resultado protegido (menos de 5 respostas) aparece como "resultado protegido", sem estimativa.
- Comparação pareada (mesmas pessoas antes e depois) é dita como tal; a não pareada compara grupos.

## Nota de cuidado (sempre no fim)
O programa é promoção de saúde e prevenção, complementar às ações da empresa. Não substitui a avaliação de riscos
psicossociais prevista na NR-1, que fica com profissionais especializados.
`;
