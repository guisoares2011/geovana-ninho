# 08 · Telas e design

O Ninho tem o mesmo visual do Sabiá, com as cores, fontes e linguagem do design system da Geovana. As telas de referência estão no canvas: https://claude.ai/artifact/3u7696tFujBf7i9WP2VHEF (números, falas e datas futuras são exemplos).

## Navegação

| Menu | Rota | Tela |
| --- | --- | --- |
| Início | `/` | Coletas abertas, próximas ações, último resultado, panorama geral discreto |
| Empresas | `/empresas` | Tabela de empresas interagentes |
| Empresas | `/empresas/:id` | Empresa, aba Resultados (padrão) com "Todos os programas": panorama da empresa e botão para o programa ativo |
| Empresas | `/empresas/:id?programa=:id` | Aba Resultados com um programa: panorama do programa |
| Empresas | `/empresas/:id/acoes` | Empresa, aba Ações |
| Ações | `/acoes` | Todas as ações, com filtros Todas, Próximas, Realizadas, por empresa e por tipo |
| Ações | `/acoes/:id` | Ação: antes e depois (pré e pós fechados), coletas; aberta mostra link e QR, fechada mostra o resultado e recolhe link e QR |
| Coleta › Formulários | `/formularios`, `/formularios/:id` | Lista e construtor |
| Coleta › Métricas | `/metricas` | Catálogo |
| Configurações | `/configuracoes` | Conectar o Claude (endereço do conector, passos e como revogar), consentimento padrão, mínimo de respostas, retenção |
| Pública | `/r/:token` | Abertura, perguntas, obrigado |
| Login | `/entrar` | E-mail e senha ou link mágico (pelo backend, spec 03); aceita `?next=`; `?erro=link` avisa que o link venceu ou já foi usado |
| OAuth | `/oauth/consent` | Permitir ou recusar o acesso do Claude ao MCP (spec 07); exige sessão |

O programa não tem página própria: aparece como seletor no cabeçalho da empresa. Na aba Resultados, o seletor começa em "Todos os programas" (panorama da empresa); escolher um programa abre o panorama dele. O detalhe de uma ação fica só na página da ação. Na aba Ações, o seletor sempre mostra um programa (o ativo, por padrão).

## Layout do painel (igual ao Sabiá)

- **Menu lateral** branco, largura 244 px, borda direita `areia`. No topo, o ícone do app (quadrado 44 px, raio 12, fundo `petroleo`, símbolo do ninho) e "Ninho" em Caudex 700 26 px `petroleo`. Itens com ícone de traço 1,6 px (20 px), padding 11×14, raio 12; ativo com fundo `verde-nevoa` e texto e ícone `verde-floresta`. Rótulo de seção "Coleta" em eyebrow verde. Embaixo, Configurações e Recolher menu.
- **Topo** branco, 66 px, borda inferior `areia`: título da página em Caudex 21 px `petroleo` à esquerda; avatar redondo 40 px (`verde-nevoa`, borda `verde-broto`, iniciais) à direita.
- **Conteúdo** em fundo `creme`, largura máxima 1120 px centralizada, padding 32×48. Cabeçalho de página com eyebrow (ex.: "Início · novembro 2026") e título em Caudex 40 px (ex.: "Olá, Geovana"); ação principal em pílula `verde-floresta` à direita.
- **Cartões** brancos com borda `areia` e raio 24, sem sombra. Rótulos de número em maiúsculas pequenas (12 px, 600, espaçamento .08em); números em Caudex `petroleo`.
- **Abas** da empresa em pílula segmentada: ativa em `petroleo` com texto branco.
- **Tabelas** em cartão branco, cabeçalho em maiúsculas 12 px `tinta-suave`, linhas separadas por `areia`, rolagem horizontal no celular.
- **Campo de link** da coleta: ícone de link numa célula `creme` à esquerda, URL com reticências, botão grudado à direita "Copiar" (`petroleo`) que vira "Copiado" com check (`verde-floresta`).

## Página pública

- Fundo `creme`, bolinhas da marca no topo, eyebrow com programa e empresa, título da ação em Caudex 34 px.
- Cartão do termo de anonimato, caixa "Li e concordo", botão "Começar" em pílula `verde-floresta`.
- Pergunta em Caudex 30 px; escala 0–10 em grade de 4 colunas, botões de 56 px; selecionado em `verde-floresta`.
- Obrigado em fundo `verde-floresta`, frase-assinatura em Caudex itálico branco e cartão do próximo encontro.

## Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `verde-floresta` | `#316E36` | Ação principal, item ativo, "depois" nos gráficos |
| `petroleo` | `#22495A` | Títulos, números, ícone do app, abas ativas, botão Copiar |
| `verde-broto` | `#B9DB97` | Detalhes, barras secundárias, faixa antes→depois |
| `verde-nevoa` | `#E3EFD4` | Item ativo do menu, selos |
| `folha-texto` | `#33503A` | Texto sobre `verde-nevoa` |
| `creme` | `#FAF7F4` | Fundo |
| `areia` | `#ECE2DB` | Bordas e divisórias |
| `branco` | `#FFFFFF` | Cartões, menu, topo |
| `tinta` | `#414141` | Texto |
| `tinta-suave` | `#5F5D5B` | Texto de apoio |
| `atencao` | `#A64B3C` | Piora, ações destrutivas |
| cinza "antes" | `#8C8783` | Ponto e linha de "antes" nos gráficos |

Raios: 12 (itens de menu, campos), 16 (caixas pequenas), 24 (cartões), 999 (pílulas). Espaços em múltiplos de 4. Fontes: Caudex (títulos, números) e Inter (resto), pelo Google Fonts.

## Logo

Símbolo de ninho formado pelas bolinhas da marca da Geovana (arco externo em `logo-broto` e `logo-palha`, arco interno em `logo-ponto`) com três ovos; o do centro em `verde-floresta` (sobre fundo escuro, branco). Nome "Ninho" em Caudex 700 `petroleo`, sem assinatura. Versões no canvas: principal, símbolo, ícone do app e favicon, sobre verde e no menu. Exportar o SVG do símbolo para `apps/web/public/` (favicon e ícone).

## Linguagem da interface

- "Empresa interagente", nunca "cliente" ou "paciente".
- Ações nomeadas como a Geovana nomeia ("Encontro Nutrir", "Vivência Integração").
- Mensagens curtas e concretas; sem ponto de exclamação; sem emoji.
- Supressão sempre explicada: "Menos de 5 respostas: resultado protegido".
