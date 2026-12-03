# PRD — Ninho

Versão 1.0 · 20/11/2026 · Autor: Guilherme Soares · Usuária principal: Geovana Grassmann

## 1. Resumo

O Ninho substitui os Google Forms que a Geovana usa para medir as ações nas empresas e vira a fonte única dos dados que vão para os relatórios. A Geovana cria formulários com perguntas ligadas a métricas, gera links e QR codes anônimos para os colaboradores, acompanha os resultados em gráficos por empresa e pede ao Claude, pelo MCP do Ninho, o relatório de cada programa.

## 2. Problema

- Cada programa tem um Google Forms próprio, com perguntas escritas de jeitos diferentes. Comparar o Encontro Nutrir da Hexagon com o Encontro 1 da fuse exige trabalho manual.
- A consolidação dos números e o relatório final são feitos à mão, conversa a conversa com o Claude.
- Os contratos já prometem regras que o Google Forms não garante sozinho: formulários sem nome nem e-mail, resultados só agregados e nenhum recorte com menos de 5 respostas (contrato Hexagon, cláusula 8).
- A proposta da fuse promete comparação de antes e depois por participante e um relatório de resultados em janeiro.
- A Geovana quer transformar esses dados em estudo científico (possivelmente com o CABSIN), o que pede dados limpos, versionados e comparáveis entre empresas.

## 3. Objetivos

1. Coletar respostas anônimas pelo celular em menos de 2 minutos por formulário.
2. Mostrar, por empresa e por ação, o antes e depois das métricas, a evolução no programa e a adesão.
3. Garantir no backend que nenhuma saída (painel, MCP) mostre recorte com menos de 5 respostas.
4. Permitir que o Claude gere o relatório de um programa a partir de uma única chamada ao MCP.

## 4. Fora do escopo do MVP

- Painel para a empresa interagente (sem data; por enquanto ela só recebe o relatório).
- Importar o diagnóstico da Hexagon e Google Forms já respondidos.
- Jornada 14 Dias com registro diário e gamificação (fase 3; o modelo de dados já prevê o momento `pulso`).
- Exportar relatório em PDF pela plataforma: o relatório sai pelo Claude.
- Integração com o Sabiá (proposta aceita virar ação).
- Diagnóstico de riscos psicossociais da NR-1, que fica com a parceira especializada.
- Código de participante digitado pela pessoa.

## 5. Usuários

| Perfil | Como entra | O que faz |
| --- | --- | --- |
| Geovana (operadora) | Login com e-mail e senha ou link mágico | Cadastra empresas e ações, monta formulários, abre e fecha coletas, vê resultados |
| Colaborador da empresa | Link ou QR code anônimo, sem login | Responde o formulário pelo celular |
| Claude | MCP com OAuth do Supabase Auth, autorizado pela Geovana | Lê dados agregados e escreve relatórios |

## 6. Histórias de usuário

| ID | Como | Quero | Para |
| --- | --- | --- | --- |
| US-01 | Geovana | cadastrar uma empresa interagente e seus programas | organizar as ações por cliente |
| US-02 | Geovana | criar ações (encontro, vivência, palestra, oficina) com data, formato e lugares | ter a linha do tempo do programa |
| US-03 | Geovana | montar formulários a partir de modelos e ligar perguntas a métricas | comparar resultados entre ações e empresas |
| US-04 | Geovana | abrir uma coleta e copiar o link ou projetar o QR code | colher respostas no começo e no fim do encontro |
| US-05 | Colaborador | responder sem me identificar, em poucos toques | participar sem medo de exposição |
| US-06 | Geovana | ver o antes e depois de cada encontro e a evolução do programa | saber se a ação funcionou |
| US-07 | Geovana | ver a adesão por coleta | saber quantos participaram em relação aos lugares |
| US-08 | Geovana | ler as falas anônimas do time | levar a voz das pessoas ao relatório |
| US-09 | Geovana | copiar um pedido de relatório e colar no Claude | gerar o relatório no meu modelo |
| US-10 | Claude | consultar dados agregados de um programa pelo MCP | escrever o relatório sem ver respostas individuais |
| US-11 | Geovana | ver um panorama geral no início | acompanhar o negócio de relance |

## 7. Requisitos funcionais

### Cadastros

- **RF-01** CRUD de empresas (nome, sigla, segmento, cidade, tamanho do time, modelo de trabalho, observações, métrica principal).
- **RF-02** CRUD de programas por empresa (nome, objetivo, início, fim, status rascunho/ativo/encerrado). Ação pontual = programa de uma ação.
- **RF-03** CRUD de ações por programa (nome, tipo, formato, data e hora, duração, lugares, local, ordem).

### Formulários e métricas

- **RF-04** Construtor de formulário com os tipos: escala 0–10, Likert 1–5, sim/não, escolha única, múltipla escolha, número, texto livre.
- **RF-05** Cada pergunta pode ser ligada a uma métrica do catálogo (campo mapeado). Texto livre não pode ser mapeado.
- **RF-06** Pergunta pode ser marcada como demográfica: só serve para recorte e nunca aparece sozinha.
- **RF-07** Publicar cria uma versão imutável. Coletas abertas continuam na versão que usavam.
- **RF-08** Modelos prontos: Diagnóstico, Pré-encontro, Pós-encontro, Fechamento.
- **RF-09** Catálogo de métricas com escala, sentido (maior é melhor, menor é melhor, neutro) e domínio. Métrica já usada não muda escala nem sentido.

### Coletas

- **RF-10** Abrir coleta para uma ação, com momento (diagnóstico, pré, pós, pulso, fechamento, acompanhamento), janela de abertura e versão do formulário.
- **RF-11** Gerar link curto com token aleatório e QR code (PNG e SVG). Campo de link com botão Copiar/Copiado.
- **RF-12** Abrir e fechar manualmente; abrir e fechar sozinha pela janela.
- **RF-13** Página pública mobile-first: abertura com termo curto, perguntas, tela de obrigado com a frase-assinatura e o próximo encontro.
- **RF-14** Pareamento de antes e depois pelo identificador aleatório do aparelho (ver spec 05).

### Resultados

- **RF-15** Lista de empresas em tabela, com programa, ações, próxima ação, adesão e variação do estresse.
- **RF-16** Empresa com abas Resultados (padrão) e Ações, e filtro de programa. Resultados abre em "Todos os programas" (panorama da empresa, na métrica principal da empresa) e, com um programa escolhido, mostra o panorama do programa.
- **RF-17** Resultados: panorama da empresa (como o time chega, primeiro diagnóstico × leitura mais recente, programas lado a lado), panorama do programa (diagnóstico × fechamento, efeito de cada encontro, encontros × métricas, adesão, práticas, falas) e, na página da ação, o resultado de cada coleta fechada e o antes e depois. Resultado só aparece com a coleta fechada.
- **RF-18** Lista de todas as ações, com filtros Todas, Próximas, Realizadas, por empresa e por tipo.
- **RF-19** Início com coletas abertas, próximas ações, último resultado e panorama geral (respostas por semana, estresse antes e depois, adesão por programa).
- **RF-20** Botão "Copiar pedido de relatório" que monta o texto para o Claude com os ids certos.

### MCP

- **RF-21** Servidor MCP remoto somente leitura com as ferramentas da spec 07, prompt `relatorio_de_acao` e recurso com o guia de linguagem.
- **RF-22** Acesso do Claude ao MCP por OAuth do Supabase Auth, como no Sabiá: a Geovana conecta pelo claude.ai e autoriza na tela de consentimento do Ninho; revoga removendo o conector (decisão de 20/11/2026).

## 8. Requisitos não funcionais

- **RNF-01** Nenhuma agregação com n < 5 sai do banco; recortes demográficos somem inteiros se um grupo tiver menos de 5.
- **RNF-02** Formulário público carrega em menos de 2 s em 4G e funciona em telas de 360 px.
- **RNF-03** Acessibilidade: contraste AA, botões de 44 px, navegação por teclado no painel.
- **RNF-04** Toda chamada ao MCP e toda abertura, fechamento e exportação ficam na tabela de auditoria.
- **RNF-05** Respostas brutas guardadas por 36 meses; depois, só agregados.
- **RNF-06** Backup semanal do schema `ninho` (o plano gratuito do Supabase não tem backup automático).
- **RNF-07** Roda no plano gratuito do Supabase junto com o Sabiá.

## 9. Métricas de sucesso

| Métrica | Meta |
| --- | --- |
| Formulário de fechamento da Hexagon (Vivência Integração, 07/12) coletado pelo Ninho | Sim |
| Relatório da fuse (janeiro) gerado pelo Claude via MCP | Sim, com uma chamada a `dados_relatorio` |
| Tempo mediano para responder um formulário pré ou pós | Até 1 minuto |
| Recortes com n < 5 expostos em qualquer saída | 0 |
| Respostas de pré e pós pareadas pelo aparelho, quando a mesma pessoa responde as duas | 70% ou mais |

## 10. Marcos

| Marco | Data alvo | Entrega |
| --- | --- | --- |
| M1 · Coleta | até 05/12/2026 | Fundação, formulários, coletas, página pública. Fechamento da Hexagon pelo Ninho |
| M2 · Resultados | até 19/12/2026 | Funções de leitura, painel da empresa, lista de ações, início |
| M3 · MCP | até 15/01/2027 | Servidor MCP e relatório da fuse |

Detalhes e critérios de aceite em `docs/specs/10-plano-de-entrega.md`.

## 11. Riscos

| Risco | Efeito | Mitigação |
| --- | --- | --- |
| Times pequenos (8 a 15 pessoas) | Muitos recortes suprimidos; risco de reidentificação | Regra de 5 no banco; recorte inteiro some se um grupo tem menos de 5; poucas perguntas demográficas |
| Safari apaga dados de script após 7 dias sem visita | Diagnóstico → fechamento 30 dias depois perde o par | Aceito; sem par a resposta entra só na média |
| Pausa do projeto gratuito após 7 dias sem uso | Links das coletas param | Sabiá no mesmo projeto mantém atividade; ping agendado a cada 3 dias |
| Prazo do M1 (05/12) curto | Fechamento da Hexagon volta ao Google Forms | Escopo do M1 só com o necessário para coletar |

## 12. Perguntas em aberto

- Condições de uso do WHOQOL-abreviado em produto comercial: confirmar antes de incluir como modelo.
- A Jornada 14 Dias da fuse precisa existir em dezembro? Se sim, entra uma versão simples (formulário diário de 2 perguntas pelo QR code do kit) junto do M2.
- ~~Autenticação do MCP: seguir o padrão do MCP do Sabiá (confirmar).~~ Resolvido em 20/11/2026: OAuth do Supabase Auth, como o Sabiá.
