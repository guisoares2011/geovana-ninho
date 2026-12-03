# 01 · Arquitetura

O front em React só desenha telas e chama o backend em `/api`, no mesmo domínio; só o backend toca no banco. É o mesmo desenho do Sabiá: app e API publicados juntos na Vercel, com o Supabase por trás (decisão de 03/12/2026). As três portas de entrada (painel, página pública e Claude) passam pelas mesmas funções SQL de leitura, então todas veem os mesmos números e a mesma regra de mínimo de 5.

```
                           Vercel · ninho.geovanagrassmann.com.br
Colaborador (celular) ──► /api/publico/... ─┐
Geovana (painel React) ──► /api/...  ────────┼──► Postgres · schema ninho, papel ninho_api
Claude (conector MCP) ───► /api/mcp ─────────┘     (tabelas com RLS, views e funções de leitura)
```

## Stack

| Camada | Escolha | Observação |
| --- | --- | --- |
| Front | React 18 + Vite + TypeScript, React Router, TanStack Query, Recharts | SPA; gráficos recebem séries prontas |
| Contratos | Zod em `packages/shared` | Importado pelo front e pelo backend |
| Backend | Node.js na Vercel (uma Vercel Function), Hono como roteador | Código em `packages/server`; painel, formulário público e MCP |
| Banco | Postgres do Supabase, schema `ninho` | RLS ligado; o backend conecta com o papel restrito `ninho_api` |
| Auth | Supabase Auth (e-mail + senha, link mágico) | Só a Geovana tem conta |
| Arquivos | Supabase Storage, bucket privado `ninho` | Logos das empresas; QR gerado sob demanda |
| Hospedagem | Vercel, em `ninho.geovanagrassmann.com.br`, região `gru1` | Mesmo provedor e mesmo modelo do Sabiá |

## Estrutura do repositório

```
ninho/
├── apps/
│   └── web/                     # React + Vite
│       ├── api/index.ts         # Vercel Function única: repassa toda requisição para packages/server
│       ├── src/
│       │   ├── app/             # rotas e layout (menu lateral + topo)
│       │   ├── pages/           # inicio, empresas, empresa, acoes, acao, formularios, metricas, configuracoes
│       │   ├── public/          # página pública da coleta (/r/:token)
│       │   ├── components/      # ui (botões, cards, tabela, abas, campo de link) e charts
│       │   └── lib/api.ts       # cliente HTTP tipado com os schemas de packages/shared
│       ├── vercel.json          # rewrites de /api e do metadata OAuth para a função; o resto vai para a SPA
│       └── index.html
├── packages/
│   ├── shared/                  # schemas Zod e tipos dos contratos
│   └── server/                  # backend (Hono)
│       ├── src/index.ts         # roteador: /api/mcp, /api/publico, /api
│       ├── src/comum/           # conexão ninho_api, auth, erros, validação, ambiente
│       ├── src/conta/           # login, saída e consentimento OAuth (cookie de sessão)
│       ├── src/painel/          # painel (cookie de sessão da Geovana)
│       ├── src/publico/         # formulário público (sem login)
│       ├── src/mcp/             # servidor MCP (token OAuth)
│       └── src/local.ts         # servidor local (`npm run dev:api`)
├── scripts/
│   └── migrar.mjs               # aplica as migrações em produção (sem `supabase db push`, ver RUNBOOK §2)
├── supabase/
│   ├── migrations/              # SQL versionado
│   ├── tests/                   # pgTAP
│   └── seed.sql                 # catálogo de métricas e modelos de formulário
├── docs/
├── CLAUDE.md
└── README.md
```

## Regras de implementação

- O front não importa nada do Supabase (o ESLint barra `@supabase/*` em `apps/web/src`). Login, saída, "quem sou eu" e o consentimento OAuth são rotas do backend (`/api/sessao`, `/api/oauth`), como no Sabiá. O backend fala com o Supabase Auth por `@supabase/ssr` e guarda a sessão em cookies httpOnly, `SameSite=Lax`, `Secure` em https. O navegador manda o cookie sozinho em toda chamada a `/api/...`, na mesma origem; o JavaScript do front nunca vê token (decisão de 03/12/2026).
- O backend acessa o banco por conexão Postgres (`NINHO_DB_URL`, com `postgres.js`) usando o papel `ninho_api`, pelo pooler do Supabase em modo transação. O papel só alcança o schema `ninho` e só as operações que o backend faz (spec 02, "RLS e permissões"). PostgREST não alcança o schema, que fica fora da API REST (decisões de 20/11/2026 e 03/12/2026).
- Toda rota valida entrada e saída com os schemas de `packages/shared`.
- Erros nunca devolvem mensagem do banco; o formato é `{ "erro": { "codigo": "...", "mensagem": "..." } }` (ver spec 03).
- O painel valida a sessão do cookie no Supabase Auth (`auth.getUser`, renovando o token vencido) e confere o `owner_id` em cada consulta (a Geovana é a única usuária hoje, mas o dado já nasce com dono).
- O MCP segue o padrão do MCP do Sabiá: fica em `/api/mcp`, usa OAuth 2.1 do Supabase Auth, valida o JWT por `auth.getUser` e tira o dono do token (spec 07).
- O código do backend importa com extensão `.js` (o TypeScript resolve para `.ts`): a Vercel compila arquivo por arquivo para ESM, e o Node exige a extensão. `packages/server` chega em `packages/shared` por caminho relativo pelo mesmo motivo.

## Mesmo projeto do Sabiá

- O Ninho usa o projeto Supabase do Sabiá, num schema próprio `ninho`. O schema não é exposto na API REST (Settings › API › Exposed schemas continua sem `ninho`).
- Plano gratuito: 500 MB de banco por projeto. O volume do Ninho fica muito abaixo disso (uma resposta ocupa poucos KB). As invocações da Vercel Function entram na cota do plano da Vercel, não na do Supabase.
- Projeto gratuito sem uso por 7 dias é pausado e os links param. Com o Sabiá no mesmo projeto, o uso de um mantém o outro ativo; mesmo assim, agendar um ping a cada 3 dias.
- O plano gratuito não tem backup automático: `pg_dump --schema=ninho` semanal para armazenamento privado (spec 09).

## Ambientes

| Ambiente | Banco | Front e backend |
| --- | --- | --- |
| Local | `supabase start` (Docker) | `vite` em `localhost:5173`, com proxy de `/api` para `npm run dev:api` (`localhost:8787`) |
| Produção | Projeto Supabase do Sabiá, schema `ninho` | Vercel, `ninho.geovanagrassmann.com.br` (front estático + Vercel Function) |

Variáveis:

| Nome | Onde | Uso |
| --- | --- | --- |
| `VITE_MCP_URL` | web (opcional) | Endereço do conector mostrado em Configurações (padrão `<origem>/api/mcp`) |
| `NINHO_DB_URL` | backend | Conexão Postgres com o papel `ninho_api` (produção: pooler em modo transação, porta 6543) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | backend | Login do painel (cookie de sessão) e validação do token OAuth do MCP. Só no servidor: na Vercel, sem prefixo `VITE_` |
| `NINHO_PUBLIC_URL` | backend | Montar links das coletas (`https://ninho.geovanagrassmann.com.br/r/<token>`) e o endereço do MCP |
| `NINHO_IP_SALT` | backend | Hash efêmero de IP só para limite de envios (spec 05) |
| `NINHO_MCP_URL`, `NINHO_AUTH_URL` | backend (opcional) | URL pública do MCP e do Auth no metadata OAuth; padrão a partir de `NINHO_PUBLIC_URL` e `SUPABASE_URL` |
| `NINHO_ORIGENS_EXTRAS` | backend (opcional) | Origens extras aceitas no CORS do MCP |

## CORS

- Painel e formulário público: mesma origem do front, sem CORS.
- MCP: aceita chamadas sem origem (cliente MCP) e, de navegador, só `NINHO_PUBLIC_URL`, `localhost:5173` e `NINHO_ORIGENS_EXTRAS`.
