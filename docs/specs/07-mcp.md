# 07 · MCP do Ninho

O MCP é um servidor remoto (Streamable HTTP) em `/api/mcp`, no mesmo backend do painel (Vercel Function), somente leitura, que chama as mesmas funções SQL do painel. Assim o Claude vê exatamente os números da tela, com a mesma regra de mínimo de respostas, e nunca recebe uma resposta individual.

## Conexão e autenticação

Segue o padrão do MCP do Sabiá (decisão de 20/11/2026). Conectores do claude.ai aceitam OAuth com registro dinâmico de cliente, não token fixo.

- URL: `https://ninho.geovanagrassmann.com.br/api/mcp`, como o `/api/mcp` do Sabiá (ou `NINHO_MCP_URL`). Transporte Streamable HTTP sem sessão, respostas em JSON.
- Authorization server: o OAuth 2.1 server do Supabase Auth do mesmo projeto, com registro dinâmico de clientes ligado e Authorization Path `/oauth/consent`.
- Metadata de recurso protegido (RFC 9728) em `https://ninho.geovanagrassmann.com.br/.well-known/oauth-protected-resource/api/mcp` (também respondido em `/api/mcp/.well-known/oauth-protected-resource`), apontando `https://<projeto>.supabase.co/auth/v1`.
- Sem token ou com token inválido: `401` com `WWW-Authenticate: Bearer resource_metadata="<URL do metadata>"`.
- Com token: a função valida o JWT com `auth.getUser` e usa o `user.id` como `p_owner` nas funções SQL. Nunca age além da dona do token.
- Tela `/oauth/consent` no app (exige sessão): mostra o cliente (ex.: "Claude") e o site dele, explica que o acesso é somente leitura e agregado, avisa "Só permita se você acabou de clicar em Conectar no Claude." e chama o backend (`/api/oauth/autorizacoes/:id`, spec 03), que usa `auth.oauth.getAuthorizationDetails`, `approveAuthorization` e `denyAuthorization` com a sessão do cookie. O front não fala com o Supabase.
- Revogar: remover o conector no Claude, ou remover o cliente OAuth em Authentication › OAuth Server no painel do Supabase (e "Revoke sessions" da usuária, se preciso).
- Implementação: SDK oficial `@modelcontextprotocol/sdk` (`WebStandardStreamableHTTPServerTransport`) sobre Hono, em Node.
- Auditoria: ator `mcp:<client_id do token>`.

## Ferramentas

Todas devolvem JSON, respeitam `suprimido` e entram na `auditoria` como `mcp.<ferramenta>`.

| Ferramenta | Entrada | Devolve |
| --- | --- | --- |
| `listar_empresas` | `busca?` | Empresas com a métrica principal e os programas (id, nome, status, período) |
| `listar_programas` | `empresa_id?`, `status?` | Programas com período, número de ações e coletas |
| `detalhar_programa` | `programa_id` | Ações em ordem, coletas de cada uma (momento, respostas, lugares, status) |
| `catalogo_metricas` | `dominio?` | Métricas com escala, sentido e descrição, para ler os números do jeito certo |
| `obter_formulario` | `coleta_id` | Perguntas da versão usada e a métrica ligada a cada uma |
| `resumo_coleta` | `coleta_id` | `fn_resumo_coleta` |
| `comparar_antes_depois` | `acao_id` ou `coleta_antes_id` + `coleta_depois_id`, `metricas?` | `[AntesDepois]` |
| `panorama_empresa` | `empresa_id`, `metrica?` | `fn_panorama_empresa`: todos os programas da empresa numa métrica (a principal, sem `metrica`), só coletas fechadas, sempre não pareado entre programas |
| `serie_programa` | `programa_id`, `metrica` | `fn_serie_programa` |
| `adesao_programa` | `programa_id` | `fn_adesao_programa` |
| `falas_coleta` | `coleta_id` | `fn_falas` + aviso de privacidade |
| `indicadores_externos` | `programa_id` | Indicadores informados pela empresa |
| `dados_relatorio` | `programa_id`, `acao_id?` | `fn_dados_relatorio`: tudo o que o relatório precisa num pacote |

Descrições das ferramentas (o texto que o Claude lê) devem dizer o que cada uma devolve, que valores `suprimido` não podem ser estimados e que o n deve aparecer junto de cada número no relatório.

## Prompt

`relatorio_de_acao(programa_id, acao_id?)`:

> Chame `dados_relatorio` com os ids informados e escreva o relatório na estrutura: 1) Empresa interagente e o que foi feito; 2) Adesão; 3) Resultados por métrica, com antes, depois, variação e n; 4) O que o time disse; 5) Leitura e recomendações para o próximo ciclo; 6) Nota de cuidado. Use a voz da Geovana: "empresa interagente", "Vivência [Palavra]", "dores que atende", sem prometer conformidade com a NR-1. Com n entre 5 e 30, fale em tendência. Não estime valores suprimidos e não cite falas que possam identificar alguém.

## Recurso

`ninho://guia-de-linguagem`: as regras de voz do design system da Geovana (texto objetivo, com começo, meio e fim; sem começar com pergunta; sem frases de efeito; concreto; primeira pessoa; responsável).

## Regras

- Nenhuma ferramenta devolve resposta individual, identificador de aparelho ou horário exato.
- Resultados grandes são paginados (`cursor`); textos longos são cortados com aviso.
- Ferramentas de escrita (`criar_coleta`, `fechar_coleta`) ficam para depois, com confirmação.

## Exemplo

"Gere o relatório da Rotina Fluida da Hexagon" → `listar_programas(busca)` → `dados_relatorio(programa_id)` → doc ou deck no modelo da Geovana.
