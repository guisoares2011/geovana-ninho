# Ninho

Plataforma da Geovana Grassmann para coletar e medir o resultado das ações de saúde integrativa nas empresas interagentes. Os colaboradores respondem formulários por um link anônimo, a Geovana vê os resultados em gráficos e o Claude gera os relatórios pelo MCP do Ninho.

- Stack: React + Vite + TypeScript no front; backend em Node (Hono) numa Vercel Function no mesmo domínio, como o Sabiá; Supabase (Postgres, Auth, Storage) por trás.
- O front não tem regra de negócio nem acessa tabelas: tudo passa pelo backend em `/api`.
- Domínio: `ninho.geovanagrassmann.com.br`.
- Mesmo projeto Supabase do Sabiá, no schema `ninho`.

## Documentos

| Arquivo | Conteúdo |
| --- | --- |
| [docs/PRD.md](docs/PRD.md) | Problema, objetivos, usuários, requisitos, métricas de sucesso e marcos |
| [docs/specs/01-arquitetura.md](docs/specs/01-arquitetura.md) | Stack, estrutura do repositório, backend, ambientes e deploy |
| [docs/specs/02-modelo-de-dados.md](docs/specs/02-modelo-de-dados.md) | Schema `ninho`: tipos, tabelas, índices, RLS |
| [docs/specs/03-api.md](docs/specs/03-api.md) | Contratos do backend: painel (`/api`) e formulário público (`/api/publico`) |
| [docs/specs/04-formularios-e-metricas.md](docs/specs/04-formularios-e-metricas.md) | Tipos de pergunta, campos mapeados, versões, catálogo de métricas |
| [docs/specs/05-coleta-anonima-e-pareamento.md](docs/specs/05-coleta-anonima-e-pareamento.md) | Link anônimo, pareamento pelo aparelho, abuso, consentimento |
| [docs/specs/06-resultados-e-relatorios.md](docs/specs/06-resultados-e-relatorios.md) | Cálculos, mínimo de 5 respostas, funções de leitura, formato dos gráficos |
| [docs/specs/07-mcp.md](docs/specs/07-mcp.md) | Servidor MCP somente leitura para o Claude |
| [docs/specs/08-telas-e-design.md](docs/specs/08-telas-e-design.md) | Navegação, telas, visual igual ao Sabiá, tokens |
| [docs/specs/09-privacidade-e-seguranca.md](docs/specs/09-privacidade-e-seguranca.md) | LGPD, retenção, backup, auditoria |
| [docs/specs/10-plano-de-entrega.md](docs/specs/10-plano-de-entrega.md) | Fases, critérios de aceite e testes |
| [docs/decisoes.md](docs/decisoes.md) | Registro das decisões tomadas |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | Rodar localmente, testes, deploy, conectar o Claude, backup e operação |
| [assets/logo/](assets/logo/) | Símbolo do Ninho e ícone do app em SVG |

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `apps/web` | Painel e página pública (React + Vite). Só desenha telas e chama o backend. `apps/web/api` é a Vercel Function que repassa para `packages/server` |
| `packages/shared` | Contratos Zod usados pelo front e pelo backend |
| `packages/server` | Backend (Hono): painel em `/api`, formulário em `/api/publico`, MCP em `/api/mcp` (OAuth como no Sabiá) |
| `supabase/migrations` | Schema `ninho`, travas, funções públicas e de leitura (mínimo de 5 respostas), retenção |
| `supabase/tests` | pgTAP |

## Rodar localmente

```bash
npm install
supabase start -x studio,imgproxy,realtime,logflare,vector,supavisor,mailpit,edge-runtime
cp packages/server/.env.example packages/server/.env   # cole a ANON_KEY de `supabase status` e troque NINHO_IP_SALT
cp apps/web/.env.example apps/web/.env.local           # cole a mesma ANON_KEY
npm run dev:api                                        # backend em http://localhost:8787 (outro terminal)
npm run dev                                            # http://localhost:5173, geovana@ninho.local / ninho-dev-123
```

Detalhes, testes e deploy em [docs/RUNBOOK.md](docs/RUNBOOK.md).

## Referências

- Spec original (Claude Docs): https://claude.ai/artifact/4NNEdojwh4PUeVC8QUSKah
- Telas e logo (Claude Design): https://claude.ai/artifact/3u7696tFujBf7i9WP2VHEF
- Design system da Geovana: https://claude.ai/artifact/BQ4N84riaxNTnG2CvCj7sn
# geovana-ninho
