# 06 · Resultados e relatórios

O banco calcula tudo e devolve séries prontas para desenhar; o front só escolhe o gráfico pelo formato que recebe. Cada número vem com o seu `n`, porque com times de 8 a 15 pessoas o tamanho da amostra faz parte da leitura.

## Regra do mínimo de respostas

- Limite = `programas.minimo_respostas` (padrão 5, nunca menor).
- Qualquer agregação com n abaixo do limite devolve `{ "suprimido": true, "n": null }`. O n também é escondido, para não revelar "3 pessoas".
- Recortes demográficos só aparecem quando todos os grupos do recorte têm n ≥ limite. Se um grupo tem 3, o recorte inteiro some (senão dá para deduzir por subtração).
- Falas (texto livre) só com n ≥ limite na coleta, em ordem aleatória e sem data.
- A regra vive nas funções SQL. Backend e front repassam `suprimido` sem recalcular.

## Resultado só com a coleta fechada

- O painel (página da ação, panoramas do programa e da empresa, último resultado e panorama do Início) só mostra médias, práticas, recortes e falas de coletas com status `fechada`. Enquanto a coleta está aberta ou agendada, só a contagem de respostas.
- Motivo: com a média visível durante a coleta, comparar duas leituras (6 e depois 7 respostas) revela o que a pessoa nova marcou.
- Reabrir uma coleta esconde o resultado de novo até ela fechar. A tela avisa isso no cartão da coleta.
- O antes e depois de uma ação só aparece com pré e pós fechados. Diagnóstico × fechamento só com os dois fechados.
- As ferramentas do MCP que já existiam (`resumo_coleta`, `comparar_antes_depois`, `serie_programa`, `dados_relatorio`) ainda não aplicam essa trava; `panorama_empresa` aplica.

## Agregados de nível acima (programa, empresa, Início)

- Um agregado só soma partes que já aparecem sozinhas: coletas fechadas e com n ≥ limite. Senão, com um encontro de 8 respostas visível e outro de 4 protegido, a média do de 4 sairia do total por subtração.
- O estresse agrupado do Início e da lista de empresas (`_estresse_agrupado`) só usa ações com pré e pós fechados e cada um com o mínimo.
- **Efeito médio por encontro**: média das variações pré → pós dos encontros com as duas coletas fechadas, cada encontro com o mesmo peso. Só entram variações visíveis. A resposta diz quantos entraram (`acoes`) de quantos mediram a métrica (`total`), e a tela explica quando algum ficou de fora.
- **Entre programas não há pareamento** (o segredo do aparelho é por programa). O panorama da empresa é leitura do time, nunca das pessoas, e o texto diz isso.
- Sem índice geral de bem-estar: uma métrica por vez. A empresa tem uma **métrica principal** (`empresas.metrica_principal`, padrão `estresse_agora`), que o panorama mostra primeiro.

## Cálculos

- Média por métrica e coleta: `avg(valor_num)` das respostas daquela coleta.
- Variação: `(media_depois − media_antes) / media_antes`. O sentido da métrica decide se é melhora (`menor_melhor` e variação negativa = melhora).
- Pareado: pares de respostas com o mesmo `aparelho_hash` nas duas coletas, excluídos os hashes repetidos dentro de uma coleta. Devolve média das diferenças e quantas pessoas melhoraram, ficaram iguais ou pioraram. O próprio número de pares precisa ser ≥ limite; abaixo disso, só a comparação não pareada.
- Não pareado: diferença de médias, com `pareado: null`.
- Sem p-valor nem "estatisticamente significativo" no MVP. Com n entre 5 e 30, percentuais arredondados ao inteiro e o texto fala em tendência.
- Adesão: respostas da coleta ÷ lugares da ação.

## Funções SQL

Todas `security definer`, `stable`, executáveis só pelo `ninho_api` (backend) e pela service role, recebem `p_owner uuid` e conferem o dono do alvo.

| Função | Retorno (jsonb) |
| --- | --- |
| `ninho.fn_resumo_coleta(p_owner, p_coleta)` | `{ coleta, n, lugares, adesao, metricas: [{ metrica, n, media, mediana, min, max, suprimido }] }` |
| `ninho.fn_antes_depois(p_owner, p_coleta_antes, p_coleta_depois, p_metricas text[] default null)` | `[AntesDepois]` |
| `ninho.fn_antes_depois_acao(p_owner, p_acao)` | `[AntesDepois]` com as coletas `pre` e `pos` da ação |
| `ninho.fn_serie_programa(p_owner, p_programa, p_metrica)` | `{ metrica, pontos: [{ acao, inicio, pre: Valor, pos: Valor }] }` |
| `ninho.fn_adesao_programa(p_owner, p_programa)` | `[{ coleta, acao, momento, respostas, lugares, adesao }]` (contagens de respostas não são suprimidas) |
| `ninho.fn_categorias(p_owner, p_coleta, p_metrica)` | `{ n, suprimido, opcoes: [{ valor, rotulo, pessoas, pct }] }` |
| `ninho.fn_recorte(p_owner, p_coleta, p_metrica, p_pergunta_demografica)` | `{ suprimido, grupos: [{ rotulo, n, media }] }` |
| `ninho.fn_falas(p_owner, p_coleta)` | `{ suprimido, falas: [text] }` embaralhadas |
| `ninho.fn_panorama(p_owner)` | `{ respostasPorSemana: [{ semana, n }], estresse: { antes, depois, variacao, acoes }, adesaoPorPrograma: [{ programa, empresa, adesao }] }` |
| `ninho.fn_dados_relatorio(p_owner, p_programa, p_acao default null)` | pacote completo para o relatório (abaixo) |
| `ninho.fn_resultados_acao(p_owner, p_acao)` | `{ minimoRespostas, antesDepois: { estado, itens: [AntesDepois] }, coletas: [{ id, momento, status, respostas, lugares, adesao, resultado: { metricas, praticas, recortes, falas } \| null }] }` |
| `ninho.fn_panorama_programa(p_owner, p_programa)` | `{ programa, metricaPrincipal, numeros, diagnosticoFechamento: { estado, itens }, encontros: [{ acao, liberado, metricas: [AntesDepois] }], efeitoMedio: [EfeitoMedio], adesao, praticas, falas }` |
| `ninho.fn_panorama_empresa(p_owner, p_empresa, p_metrica default null)` | `{ empresa, metrica, metricaPrincipal, numeros, comoOTimeChega: [{ coleta…, linhaDeBase, valor: Valor }], comparacao: { antes, depois, itens } \| null, programas: [{ …, efeitoMedio, diagnosticoFechamento: { estado, item } }], indicadoresExternos }` |

Estados: `antesDepois.estado` = `sem_pre_e_pos` · `aguardando` · `pronto`; `diagnosticoFechamento.estado` = `sem_diagnostico` · `sem_fechamento` · `aguardando` · `pronto`. `EfeitoMedio = { metrica, variacao, melhora, acoes, total }`.

Tipos:

```ts
type Valor = { n: number | null; media: number | null; suprimido: boolean };

type AntesDepois = {
  metrica: { chave: string; nome: string; sentido: 'maior_melhor' | 'menor_melhor' | 'neutro'; minimo: number; maximo: number };
  antes: Valor;
  depois: Valor;
  variacao: number | null;        // -0.36 = −36%
  melhora: boolean | null;
  pareado: { pares: number; melhoraram: number; iguais: number; pioraram: number; mediaDiferenca: number } | null;
};
```

## Gráficos (painel)

| Visão | Pergunta que responde | Gráfico | Fonte |
| --- | --- | --- | --- |
| Coleta fechada (página da ação) | O que esta coleta mostrou? | Tabela de médias com n, barras de práticas e recortes, falas | `fn_resultados_acao` |
| Antes e depois da ação (página da ação) | O encontro mudou o estresse na hora? | Dois pontos ligados por métrica (escala 0–10), variação em % | `fn_resultados_acao` |
| Diagnóstico × fechamento (programa) | O programa funcionou? | Dois pontos ligados por métrica, pareado quando dá | `fn_panorama_programa` |
| Efeito de cada encontro (programa) | Como o time chegou e saiu de cada encontro? | Linha pré e linha pós por encontro, com o efeito médio | `fn_panorama_programa` |
| Encontros × métricas (programa) | Que encontro mexeu em quê? | Tabela de variações, células protegidas hachuradas | `fn_panorama_programa` |
| Práticas ao longo do programa | O que o time levou para a rotina? | Tabela de % de pessoas por coleta fechada | `fn_panorama_programa` |
| Adesão | Quantos responderam? | Barras de respostas sobre lugares | `fn_adesao_programa` |
| Como o time chega (empresa) | A empresa está melhorando? | Linha tracejada da linha de base e pontos do pré, por data | `fn_panorama_empresa` |
| Primeiro diagnóstico e leitura mais recente (empresa) | Quanto mudou desde o começo? | Dois pontos ligados por métrica, sempre não pareado | `fn_panorama_empresa` |
| Programas lado a lado (empresa) | Qual programa funcionou melhor? | Tabela: adesão, efeito médio, diagnóstico → fechamento | `fn_panorama_empresa` |
| Recortes | Há diferença entre grupos? | Barras por grupo ou cartão "Resultado protegido" | `fn_recorte` |
| Falas | O que disseram? | Cartões de citação | `fn_falas` |
| Panorama (início) | Visão geral de todas as empresas | Barras por semana, ponto antes/depois, barras de adesão | `fn_panorama` |

Cores: antes em cinza quente `#8C8783`, depois em `verde-floresta #316E36`, faixa entre eles em `verde-broto #B9DB97`, piora em `atencao #A64B3C`. O n aparece em todo cartão.

## Relatório

O Ninho entrega os dados; quem escreve o relatório é o Claude, pelo MCP (spec 07), no modelo da Geovana:

1. Empresa interagente e o que foi feito (ações, datas, lugares).
2. Adesão e participação.
3. Resultados por métrica, com antes e depois e o n.
4. O que o time disse (falas anônimas).
5. Leitura da Geovana e recomendações para o próximo ciclo.
6. Nota de cuidado: promoção de saúde e prevenção, complementar; não substitui a avaliação de riscos psicossociais da NR-1.

`fn_dados_relatorio` devolve:

```json
{
  "empresa": { "nome": "Hexagon", "segmento": "Esporte", "tamanhoTime": 15 },
  "programa": { "nome": "Rotina Fluida", "inicio": "2026-11-10", "fim": "2026-12-07", "minimoRespostas": 5 },
  "acoes": [{ "nome": "Encontro Nutrir", "inicio": "…", "formato": "online", "lugares": 15, "coletas": [{ "momento": "pos", "respostas": 11 }] }],
  "adesao": [],
  "antesDepois": [{ "acao": "Encontro Nutrir", "itens": [] }],
  "series": [],
  "praticas": [],
  "falas": [],
  "indicadoresExternos": [],
  "avisos": ["2 recortes suprimidos por terem menos de 5 respostas", "Comparação do Encontro Regular não pareada"]
}
```

O botão "Copiar pedido de relatório" (`GET /relatorio/pedido`) monta um texto como:

> Gere o relatório do programa Rotina Fluida da Hexagon (programa_id …) usando o MCP do Ninho: chame `dados_relatorio` e escreva no meu modelo, com o n de cada número e a nota de cuidado sobre a NR-1.
