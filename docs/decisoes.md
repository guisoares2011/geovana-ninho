# Decisões

Registro das decisões do Ninho, mais recentes primeiro. Quando uma decisão mudar, acrescente uma linha nova em vez de apagar a antiga.

| Data | Decisão | Motivo |
| --- | --- | --- |
| 03/12/2026 | Login no backend, como no Sabiá: `/api/sessao` (entrar, link mágico, sair, quem sou eu) e `/api/oauth` (consentimento do MCP), com a sessão do Supabase Auth em cookies httpOnly (`@supabase/ssr`) e checagem de `Origin` contra CSRF. O front deixa de usar `supabase-js` e as variáveis `VITE_SUPABASE_*`; o painel deixa de aceitar `Authorization: Bearer` (fica só no MCP). Substitui "o client do Supabase no front serve apenas para login" (CLAUDE.md, regra 1) | Pedido do Gui ("opção B"): no Sabiá a URL e a chave do Supabase são privadas, e a Vercel recusava a variável pública. Com o cookie httpOnly o token também sai do alcance do JavaScript |
| 03/12/2026 | Em produção, as migrações do Ninho são aplicadas por `npm run db:migrar` (`scripts/migrar.mjs`), com controle próprio em `ninho_migracoes.aplicadas`, e não por `supabase db push`. Localmente, `supabase start`/`db reset` continuam iguais | O histórico da CLI é um só por projeto e já tem as migrações do Sabiá: o `db push` de cada repositório recusa as versões do outro, e `migration repair` apagaria o histórico do Sabiá |
| 03/12/2026 | Backend sai das Edge Functions do Supabase e vai para uma Vercel Function (Node + Hono) no domínio do Ninho, como o Sabiá: painel em `/api`, formulário em `/api/publico`, MCP em `/api/mcp`. O código fica em `packages/server`. Substitui "tudo via Edge Functions" (20/11/2026); o front continua sem regra de negócio | Pedido do Gui ("fazer igual ao Sabiá"): um deploy só, mesmo domínio, sem CORS, mesmo modelo do Sabiá |
| 03/12/2026 | O backend conecta ao Postgres com o papel `ninho_api` (`NINHO_DB_URL`, pooler em modo transação), restrito ao schema `ninho` e às operações do backend. Substitui a conexão por `SUPABASE_DB_URL` (20/11/2026); o schema continua fora da API REST | Na Vercel, a connection string fica fora do Supabase. Com o papel restrito, um vazamento só alcança o que o painel já faz, e não o Sabiá nem o Auth |
| 21/11/2026 | Aba Resultados da empresa com níveis: "Todos os programas" (panorama da empresa, padrão, com botão para o programa ativo) e um programa (panorama do programa). O detalhe da ação sai da aba e fica na página da ação. Sai `fn_resultados_programa`; entram `fn_panorama_empresa`, `fn_panorama_programa` e `fn_resultados_acao` | Pedido do Gui: só dava para ver uma ação por vez, sem a melhora da empresa nem o panorama do programa. Opção A da análise de panoramas; cada pergunta num lugar só |
| 21/11/2026 | Resultado só com a coleta fechada: página da ação, panoramas e Início. Reabrir esconde o resultado até fechar de novo. O antes e depois pede pré e pós fechados | Pedido do Gui. Com a média visível durante a coleta, a diferença entre duas leituras revela a resposta de uma pessoa |
| 21/11/2026 | Agregados de nível acima só somam coletas fechadas e com o mínimo sozinhas; `_estresse_agrupado` (Início e lista de empresas) corrigido | Antes, um encontro protegido podia ser deduzido do total por subtração |
| 21/11/2026 | Métrica principal por empresa (`empresas.metrica_principal`, padrão estresse percebido agora); o panorama da empresa abre nela | Pedido do Gui: cada empresa tem uma dor específica. Pode descer para o programa depois |
| 21/11/2026 | Efeito médio por encontro = média das variações dos encontros, cada um com o mesmo peso, só com variações visíveis | Recomendação da análise de panoramas, fácil de explicar no relatório. A confirmar com a Geovana |
| 21/11/2026 | MCP ganha `panorama_empresa`, sobre a mesma função do painel | Pedido do Gui: relatório da empresa em vários programas |
| 20/11/2026 | Selects do painel no componente do Sabiá (Radix Select, `components/ui/Seletor.tsx`), em CSS do Ninho; foco com borda verde-floresta para manter contraste AA | Pedido do Gui: o select do Sabiá é mais bonito que o nativo |
| 20/11/2026 | MCP com OAuth 2.1 do Supabase Auth, como o MCP do Sabiá: registro dinâmico de cliente, consentimento em `/oauth/consent` no app, JWT validado com `auth.getUser`. Sai o token fixo criado em Configurações (RF-22) e a tabela `mcp_tokens` | Pedido do Gui ("seguir o padrão do Sabiá"); conectores do claude.ai não aceitam token fixo |
| 20/11/2026 | Edge Functions acessam o banco por conexão Postgres direta (`SUPABASE_DB_URL`), não por PostgREST | O schema `ninho` fica fora da API REST; `supabase.schema('ninho').rpc()` só funcionaria expondo o schema |
| 20/11/2026 | Modelos de formulário do seed sem dona (`formularios.owner_id` nulo só quando `modelo = true`); qualquer formulário próprio pode nascer de um modelo | Os modelos nascem antes de existir usuária |
| 20/11/2026 | Validação da resposta pública dentro do banco (`fn_registrar_resposta`), com o HMAC do aparelho calculado lá | Uma transação só, segredo do pareamento nunca sai do banco |
| 20/11/2026 | Recorte demográfico conta quem não respondeu a pergunta demográfica como grupo "Não informado", sujeito ao mínimo | Sem isso daria para deduzir esse grupo por subtração do total |
| 20/11/2026 | Lista de ações, resultados do programa, início e lista de empresas vêm de funções SQL (`fn_lista_empresas`, `fn_inicio`, `fn_resultados_programa`) | Agregados num lugar só (CLAUDE.md, regra 2) |
| 20/11/2026 | Visual igual ao do Sabiá: menu lateral branco com ícones, item ativo em verde-névoa, ícone do app em petróleo, barra de topo branca com título e avatar | Uma família de produtos para a Geovana |
| 20/11/2026 | Navegação: Início, Empresas, Ações, Formulários, Métricas, Configurações. Empresa com abas Resultados e Ações; programa como filtro | A primeira versão com página de programa confundia |
| 20/11/2026 | Empresas em tabela | Comparar empresas lado a lado |
| 20/11/2026 | Logo: ninho de bolinhas com três ovos, nome "Ninho" em Caudex 700 petróleo, sem assinatura da Geovana | Identidade própria dentro da família visual dela |
| 20/11/2026 | Pareamento só pelo aparelho (UUID aleatório por programa no navegador, gravado como HMAC); sem código digitado | Formulário curto; código manual saiu a pedido |
| 20/11/2026 | IP e fingerprint de navegador descartados | Pouco confiáveis e identificam a pessoa mais do que o necessário |
| 20/11/2026 | Empresa só recebe o relatório; painel da empresa sem data | Foco no uso da Geovana |
| 20/11/2026 | Não importar dados antigos (diagnóstico da Hexagon, Google Forms) | O histórico começa nas próximas coletas |
| 20/11/2026 | Domínio `ninho.geovanagrassmann.com.br` | Subdomínio do site dela |
| 20/11/2026 | Mesmo projeto Supabase do Sabiá, schema `ninho` | Plano gratuito; o uso de um mantém o outro ativo |
| 20/11/2026 | Respostas brutas por 36 meses; depois, só agregados | Prazo que entra nos próximos contratos |
| 20/11/2026 | Estudo científico com termo específico e comitê de ética, a alinhar com o CABSIN | Uso dos dados em pesquisa |
| 20/11/2026 | Mínimo de 5 respostas aplicado no banco, configurável por programa, nunca abaixo de 5 | Contratos (Hexagon, cláusula 8) e LGPD |
| 20/11/2026 | React no front sem regra de negócio; tudo via Edge Functions | Pedido do Gui; regra num lugar só |
