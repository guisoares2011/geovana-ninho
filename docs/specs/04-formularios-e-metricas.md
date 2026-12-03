# 04 · Formulários e métricas

A Geovana escreve cada pergunta do jeito dela; ao ligar a pergunta a uma métrica do catálogo, o Ninho passa a saber a escala e o sentido daquele número. É isso que permite comparar ações e empresas com textos diferentes.

## Tipos de pergunta

| Tipo | Valor gravado | Pode ser mapeado | Gráfico padrão |
| --- | --- | --- | --- |
| `escala_0_10` | `valor_num` 0–10 inteiro | Sim (métrica `escala_0_10`) | Média com antes e depois |
| `likert_1_5` | `valor_num` 1–5 | Sim (métrica `likert_1_5`) | Barras empilhadas |
| `sim_nao` | `valor_num` 0 ou 1 | Sim (métrica `sim_nao`) | % de sim |
| `escolha_unica` | `valor_opcoes` com 1 item | Sim, se a métrica for `categoria` | Barras por opção |
| `multipla_escolha` | `valor_opcoes` | Sim, se a métrica for `categoria` | Barras, % de pessoas |
| `numero` | `valor_num` | Sim (métrica `numero`) | Média e distribuição |
| `texto_livre` | `valor_texto` | Não | Falas, só com 5+ respostas |

Pergunta demográfica (faixa etária, área, modelo de trabalho) é `escolha_unica` com `demografica = true`. Ela não é mapeada e só serve para recorte.

## Regras

1. A pergunta mapeada herda escala e opções da métrica; o construtor não deixa editar escala de pergunta mapeada.
2. Publicar cria uma versão nova e imutável. O rascunho seguinte começa como cópia da última publicada.
3. Coletas já criadas continuam na versão com que foram criadas.
4. Métrica travada (já tem resposta) não muda tipo, mínimo, máximo nem sentido. Para mudar, cria-se outra métrica.
5. Formulário curto é regra de produto: o construtor avisa a partir de 6 perguntas ("formulários pré e pós funcionam melhor com até 3 perguntas").

## Catálogo inicial (seed)

```sql
insert into ninho.metricas (chave, nome, descricao, tipo_escala, minimo, maximo, sentido, dominio, opcoes) values
('estresse_agora',       'Estresse percebido agora',           'Como a pessoa avalia o próprio estresse no momento.', 'escala_0_10', 0, 10, 'menor_melhor', 'estresse', null),
('tensao_corpo_agora',   'Tensão no corpo agora',              null, 'escala_0_10', 0, 10, 'menor_melhor', 'estresse', null),
('foco_semana',          'Foco no trabalho na última semana',  null, 'escala_0_10', 0, 10, 'maior_melhor', 'foco', null),
('interrupcoes_semana',  'Interrupções que atrapalham o foco', null, 'likert_1_5', 1, 5,  'menor_melhor', 'foco', null),
('pressao_prazos',       'Pressão por prazos',                 null, 'likert_1_5', 1, 5,  'menor_melhor', 'estresse', null),
('sono_semana',          'Qualidade do sono na última semana', null, 'escala_0_10', 0, 10, 'maior_melhor', 'sono', null),
('desligar_trabalho',    'Facilidade de desligar do trabalho', null, 'escala_0_10', 0, 10, 'maior_melhor', 'sono', null),
('energia_fim_dia',      'Energia ao fim do expediente',       null, 'escala_0_10', 0, 10, 'maior_melhor', 'energia', null),
('satisfacao_vivencia',  'Satisfação com a vivência',          null, 'escala_0_10', 0, 10, 'maior_melhor', 'satisfacao', null),
('recomendaria',         'Recomendaria a vivência',            'Base para NPS.', 'escala_0_10', 0, 10, 'maior_melhor', 'satisfacao', null),
('praticas_semana',      'Práticas usadas na semana',          null, 'categoria', null, null, 'neutro', 'pratica',
  '[{"valor":"respiracao","rotulo":"Respiração"},{"valor":"meditacao","rotulo":"Meditação"},{"valor":"aromaterapia","rotulo":"Aromaterapia"},{"valor":"outra","rotulo":"Outra"}]');
```

O WHOQOL-abreviado (domínios físico, psicológico, relações sociais e meio ambiente, como métricas compostas) só entra depois de confirmadas as condições de uso do instrumento em produto comercial.

## Modelos de formulário (seed)

| Modelo | Momento | Perguntas |
| --- | --- | --- |
| Pré-encontro | `pre` | Estresse agora (0–10) · Tensão no corpo agora (0–10) |
| Pós-encontro | `pos` | Estresse agora · Tensão no corpo agora · Práticas usadas na semana · Recado sobre o encontro (texto livre, opcional) |
| Diagnóstico | `diagnostico` | Estresse agora · Foco na semana · Interrupções · Pressão por prazos · Sono na semana · Desligar do trabalho · Energia ao fim do dia · O que mais pesa na sua rotina hoje? (texto livre, opcional) |
| Fechamento | `fechamento` | As mesmas métricas do diagnóstico · Satisfação com a vivência · Recomendaria · O que você leva para a rotina? (texto livre) |

Rótulos das pontas das escalas ficam na pergunta (`opcoes.rotulos = { "min": "nada", "max": "muito" }`).

## Construtor (tela)

- Coluna da esquerda: lista de perguntas com selo "Campo mapeado: <métrica>" ou "Livre".
- Centro: edição da pergunta selecionada (texto, tipo, obrigatória, métrica do catálogo, demográfica).
- Direita: prévia no celular.
- Topo: versão publicada, aviso de rascunho com alterações, "Testar como colaborador" e "Publicar vN".
