---
name: relatorio-ninho
description: Gera o relatório em PDF de uma ação (encontro, vivência, palestra) ou de um programa da Geovana para uma empresa interagente, buscando os dados no MCP do Ninho e usando o modelo visual do Ninho. Use quando pedirem relatório, resultado ou PDF de uma ação ou programa.
---

# Relatório do Ninho

Gera um PDF A4 no modelo "Ninho — modelos de relatório" (https://claude.ai/artifact/Gg3xTQVDjCyxurDT6fkgh9) a partir dos dados agregados do MCP do Ninho. Há dois tipos:

| Tipo | Quando | Páginas |
| --- | --- | --- |
| `acao` | Um encontro, vivência, palestra ou oficina | 2: resumo, números, antes e depois, práticas · falas, leitura, próximos passos, como medimos, nota de cuidado, frase-assinatura |
| `programa` | O ciclo inteiro de uma empresa | 7: capa · resumo, números e ações · resultados · adesão, práticas, indicadores · falas e leitura · recomendações, como medimos, nota de cuidado · frase-assinatura e contatos |

O gerador é `scripts/gerar_relatorio.py` (nesta pasta da skill). Exemplos completos do JSON de entrada em `exemplos/`.

## Passo a passo

1. **Entender o pedido.** Nome de encontro ou vivência → `acao`. Empresa ou programa inteiro → `programa`. Se não der para saber qual ação ou programa, pergunte uma vez, citando as opções que o MCP mostrar.
2. **Buscar os dados no MCP do Ninho.** Só ferramentas de leitura:
   - `listar_empresas(busca)` e `listar_programas(empresa_id)` para achar os ids.
   - `detalhar_programa(programa_id)` para ver as ações, as coletas e os lugares.
   - Programa: `dados_relatorio(programa_id)`.
   - Ação: `dados_relatorio(programa_id, acao_id)`; se faltar algo, `comparar_antes_depois(acao_id)` e `falas_coleta(coleta_id)` da coleta pós.
   - `catalogo_metricas()` quando precisar da escala e do sentido de uma métrica.
   - Se o MCP do Ninho não estiver conectado, diga isso e pare. Nunca invente números. Para testar só o layout, use os arquivos de `exemplos/`, avisando que são fictícios.
3. **Montar o JSON** no formato abaixo, copiando os números do MCP sem recalcular.
4. **Escrever os textos** (`textos.resumo`, `textos.leitura`, `textos.proximosPassos` ou `textos.recomendacoes`) seguindo "Voz e cuidados".
5. **Gerar o PDF:**
   ```bash
   python3 scripts/gerar_relatorio.py dados.json "Relatorio-Encontro-Nutrir-Hexagon-2026-11-17.pdf"
   ```
   Precisa de Python 3 com `playwright` e o Chromium (`pip install playwright && playwright install chromium`). Sem Playwright: rode com `--so-html` e imprima o HTML no Chrome em A4, margens "nenhuma", com "gráficos de fundo" ligado.
6. **Conferir.** Converta o PDF em imagens (`pdftoppm -r 60 -png saida.pdf pg`) e olhe cada página: nada pode passar do rodapé nem ficar cortado. Se passar, encurte os textos até caber nos limites da tabela abaixo; não diminua fontes.
7. **Entregar** o PDF com uma linha de resumo. Nome do arquivo: `Relatorio-<Acao ou Programa>-<Empresa>-<AAAA-MM-DD>.pdf`.

## Formato do JSON

Campos comuns:

| Campo | Conteúdo | Limite para caber |
| --- | --- | --- |
| `tipo` | `"acao"` ou `"programa"` | |
| `empresa` | `{ "nome", "segmento", "tamanhoTime" }` | |
| `programa` | `{ "nome", "periodoTexto" (programa: "10 de novembro a 7 de dezembro de 2026"), "minimoRespostas" }` | |
| `destaques` | 4 cartões `{ "rotulo", "valor", "detalhe", "cor": "verde" para melhora }` | exatamente 4; `valor` até 8 caracteres |
| `antesDepois` | `[{ "metrica", "min", "max", "sentido": "menor_melhor" \| "maior_melhor", "antes", "depois", "variacao" (fração, −0,36 = −36%), "melhora", "suprimido" }]` | ação até 3; programa até 5 |
| `rodapeAntesDepois` | n de cada coleta e pares, ex.: "Pré: 12 respostas · pós: 11 · 9 pessoas pareadas pelo aparelho." | 1 linha |
| `praticas` | `{ "titulo"?, "n", "itens": [{ "rotulo", "pct" (fração) }] }` | até 5 itens |
| `falas` | frases do time, sem nada que identifique alguém | até 3, até 110 caracteres cada |
| `textos.resumo` | o que foi feito e o principal resultado, com números | até 420 caracteres |
| `textos.leitura` | parágrafos de interpretação | ação 2, programa 3; até 330 caracteres cada |
| `textos.comoMedimos` | opcional; se ausente, usa o texto padrão do gerador | até 4 itens |

Só `acao`:

| Campo | Conteúdo |
| --- | --- |
| `acao` | `{ "nome", "data" ("17/11/2026"), "formato" ("Online · 30 min"), "lugares" }` |
| `textos.proximosPassos` | 3 itens de até 110 caracteres |

Só `programa`:

| Campo | Conteúdo | Limite |
| --- | --- | --- |
| `dataRelatorio` | "Dezembro de 2026" | |
| `acoes` | `[{ "data" ("10/11"), "nome", "tema", "pratica", "respostas" ("13 · 12") }]` | até 6 |
| `serie` | `{ "metrica", "nota", "pontos": [{ "rotulo", "data", "pre", "pos" }] }` (use `null` em valor suprimido) | até 6 pontos |
| `tituloAntesDepois` | "Do diagnóstico ao fechamento" | |
| `adesao` | `[{ "rotulo", "respostas", "lugares" }]` | até 10 |
| `indicadoresExternos` | `[{ "nome", "antes", "depois" }]` ou `[]` | até 3 |
| `avisos` | recortes e valores protegidos, em frases curtas | até 2 |
| `textos.recomendacoes` | próximos passos para o ciclo seguinte | até 5 itens de 120 caracteres |

### De `dados_relatorio` para o JSON

- `empresa`, `programa` → iguais.
- `antesDepois[].itens` (ação) ou a comparação diagnóstico × fechamento (programa) → `antesDepois`: `metrica.nome` → `metrica`; `antes.media` → `antes`; `depois.media` → `depois`; `variacao`, `melhora`; qualquer lado com `suprimido: true` → `"suprimido": true`.
- `series[0]` → `serie` (métrica de estresse, salvo pedido diferente).
- `adesao` → `adesao` (`respostas`, `lugares`).
- `praticas` → `praticas` (`pessoas / n` vira `pct`).
- `falas` → escolha até 3 (ver cuidados).
- `avisos` → `avisos`.
- `destaques`: monte com o que o MCP trouxe. Ação: respostas pré e pós, a variação das duas métricas principais e "melhoraram X de Y" dos pares. Programa: número de ações, total de respostas, adesão média e a variação do estresse do diagnóstico ao fechamento.

## Voz e cuidados

- Quem fala é a Geovana. A empresa atendida é a **empresa interagente**; nunca "cliente", "paciente" nem "tratamento". Use "dores que atende" e "caminhos de cuidado".
- Texto objetivo e claro, com começo, meio e fim. Não comece com pergunta. Sem frases de efeito, ganchos, nem construções do tipo "não é X, é Y". Fale do que aconteceu na sala e na rotina, com números.
- Todo número vem com o seu n por perto (no rodapé do gráfico ou no texto).
- Com n entre 5 e 30, fale em **tendência** ou **indica**; nunca "comprova" nem "estatisticamente significativo".
- Valor suprimido não é estimado nem comentado como número. Diga só que o recorte ficou protegido por ter menos de 5 respostas.
- Falas: copie como vieram, só corrigindo digitação. Descarte as que tiverem nomes, cargos, áreas pequenas, datas ou situações que identifiquem alguém.
- Não prometa conformidade com a NR-1. A nota de cuidado do gerador já diz que a ação é promoção de saúde e prevenção, complementar, e que os resultados podem compor evidências do gerenciamento de riscos da empresa.
- Sem emoji.

## Conferência final

- [ ] Números iguais aos do MCP (nada recalculado, nada estimado).
- [ ] n visível em cada gráfico ou cartão.
- [ ] Nenhuma fala identificável.
- [ ] Textos dentro dos limites; nenhuma página passa do rodapé.
- [ ] Nota de cuidado presente (o gerador inclui sempre).
