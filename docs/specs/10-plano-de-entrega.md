# 10 · Plano de entrega

A ordem segue as entregas já prometidas: o formulário de fechamento da Hexagon na Vivência Integração (07/12/2026) e o relatório da fuse em janeiro de 2027.

## M1 · Coleta (até 05/12/2026)

Escopo:

1. Monorepo (`apps/web`, `packages/shared`, `supabase/`), CI com lint, typecheck e testes.
2. Migrações do schema `ninho` (spec 02), seed de métricas e modelos (spec 04).
3. Login da Geovana; layout do painel igual ao Sabiá (menu lateral e topo).
4. Backend do painel (`/api`): empresas, programas, ações, formulários (rascunho e publicação), coletas, QR.
5. Formulário público (`/api/publico`) e página pública `/r/:token` com pareamento pelo aparelho.
6. Telas: Empresas (tabela), Empresa › Ações, Ações, Ação (campo de link e QR), Formulários (construtor).

Critérios de aceite:

- [ ] A Geovana cria a empresa Hexagon, o programa Rotina Fluida e a ação Vivência Integração.
- [ ] Ela duplica o modelo Fechamento, publica e abre a coleta; copia o link e projeta o QR.
- [ ] Um celular responde em até 1 minuto, sem login, e vê a tela de obrigado.
- [ ] Nenhuma tabela do schema `ninho` é acessível com a anon key (teste automatizado).
- [ ] Respondendo pré e pós no mesmo navegador, as duas respostas têm o mesmo `aparelho_hash`; em programas diferentes, hashes diferentes.
- [ ] Nenhum IP, user agent ou UUID puro de aparelho é gravado.

## M2 · Resultados (até 19/12/2026)

Escopo:

1. Funções de leitura da spec 06 com a regra de mínimo de respostas.
2. Rotas de resultados na `api`.
3. Telas: Empresa › Resultados, Início (com panorama), Métricas, Configurações (consentimento, mínimo).
4. "Copiar pedido de relatório".

Critérios de aceite:

- [ ] Coleta com 4 respostas aparece como "resultado protegido" em todas as telas.
- [ ] Recorte com um grupo de 3 some inteiro.
- [ ] Antes e depois mostra pareado quando há 5 pares ou mais, e não pareado com aviso caso contrário.
- [ ] Os números do painel batem com uma planilha de conferência montada à mão a partir dos dados de teste.

## M3 · MCP (até 15/01/2027)

Escopo:

1. MCP em `/api/mcp` com as ferramentas, o prompt e o recurso da spec 07.
2. OAuth do Supabase Auth como no Sabiá (tela `/oauth/consent`, metadata de recurso protegido) e "Conectar o Claude" em Configurações; auditoria das chamadas.

Critérios de aceite:

- [ ] Conectado ao Claude, "gere o relatório da Sustentabilidade Cognitiva da fuse" funciona com `listar_programas` + `dados_relatorio`.
- [ ] Nenhuma ferramenta devolve resposta individual, hash de aparelho ou horário exato.
- [ ] Acesso revogado (conector removido ou cliente OAuth apagado no Supabase) é recusado na chamada seguinte.

## Depois

- Jornada 14 Dias (momento `pulso`, formulário diário de 2 perguntas pelo QR code do kit). Se precisar existir em dezembro para a fuse, entra numa versão simples junto do M2.
- Ferramentas de escrita no MCP (`criar_coleta`, `fechar_coleta`).
- Painel para a empresa (sem data).
- WHOQOL-abreviado como modelo, depois de confirmadas as condições de uso.

## Testes

| Camada | Ferramenta | O que cobre |
| --- | --- | --- |
| Banco | pgTAP (`supabase test db`) | Funções de leitura com n = 4, 5 e 6; recorte com grupo pequeno; hashes repetidos na mesma coleta; travas de métrica e de versão; permissões de `anon` e do papel `ninho_api` |
| Backend | Vitest em `packages/server` (integração com `NINHO_INTEGRACAO=1`) | Validação de entrada, erros, roteamento e rewrite da Vercel, metadata OAuth do MCP, limite de envios, geração de token e HMAC |
| Contratos | Vitest em `packages/shared` | Schemas Zod com exemplos válidos e inválidos |
| Front | Vitest + Testing Library; Playwright para o fluxo público | Fluxo de resposta no celular (390 px), copiar link, abas da empresa |

Dados de teste: um seed `supabase/seed.dev.sql` com a Hexagon e números próximos aos do canvas, marcados como fictícios.
