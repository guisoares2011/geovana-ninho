# 03 · API

O backend (Vercel Function, código em `packages/server`) atende o front no mesmo domínio: o painel em `/api`, com o cookie de sessão da Geovana, e o formulário em `/api/publico`, sem login. O MCP fica em `/api/mcp` (spec 07). Os schemas abaixo são resumos; a fonte de verdade é `packages/shared`.

## Convenções

- Base: `/api` (painel) e `/api/publico` (formulário), na mesma origem do front.
- JSON em `camelCase`. Datas em ISO 8601 UTC.
- Listas paginadas com `?cursor=&limite=` (padrão 50) e resposta `{ itens: [...], proximoCursor: string | null }`.
- Erro:

```json
{ "erro": { "codigo": "coleta_fechada", "mensagem": "Esta coleta já foi encerrada." } }
```

| HTTP | `codigo` | Quando |
| --- | --- | --- |
| 400 | `entrada_invalida` | Falha de validação (com `campos` no erro) |
| 401 | `nao_autenticado` | Sem sessão, sessão inválida ou e-mail e senha que não conferem |
| 403 | `sem_permissao` | Alvo de outro dono, ou pedido que muda algo vindo de outra origem (CSRF) |
| 404 | `nao_encontrado` / `coleta_inexistente` | |
| 409 | `conflito` | Ex.: métrica travada, versão publicada |
| 410 | `coleta_fechada` / `coleta_agendada` | Fora da janela |
| 429 | `muitas_requisicoes` | Limite de envios |
| 500 | `erro_interno` | Sem detalhe do banco |

## Sessão e consentimento OAuth

Login no backend, como no Sabiá (decisão de 03/12/2026). A sessão do Supabase Auth fica em cookies httpOnly, `SameSite=Lax` e `Secure` em https, gravados pelo backend (`@supabase/ssr`). Respostas com `Cache-Control: no-store`.

| Método e rota | Corpo / parâmetros | Resposta |
| --- | --- | --- |
| `GET /sessao` | | `{ usuaria: { id, email, nome } \| null }` (renova o token vencido) |
| `POST /sessao/entrar` | email, senha | `{ usuaria }` e os cookies; senha errada → `401` "E-mail ou senha não conferem." |
| `POST /sessao/link` | email, proximo? (caminho interno) | `{ enviado: true }`, mesmo para e-mail sem conta (não revela quem tem acesso). Link mágico com PKCE: precisa ser aberto no mesmo navegador |
| `GET /sessao/confirmar` | `code` ou `token_hash` + `type`, `next` | Destino do link do e-mail: grava a sessão e redireciona (`303`) para `next`; link vencido ou já usado → `/entrar?erro=link` |
| `POST /sessao/sair` | | `204`; encerra só esta sessão (`scope: local`), sem derrubar o Sabiá nem o conector do Claude |
| `GET /oauth/autorizacoes/:id` | | `{ cliente: { nome, uri }, email, redirecionar }`; `redirecionar` vem preenchido quando o acesso já foi concedido. Pedido vencido → `404` |
| `POST /oauth/autorizacoes/:id/decisao` | decisao: `aprovar` \| `recusar` | `{ redirecionar }` (volta ao Claude); falha → `409` |

- `/oauth/...` exige sessão.
- Todo `POST`, `PUT`, `PATCH` e `DELETE` em `/api` (sessão e painel) exige o cabeçalho `Origin` igual à origem do Ninho; sem ele ou com outra origem, `403 sem_permissao`.

## `api` (painel)

Todas exigem o cookie de sessão. `Authorization: Bearer` não vale no painel (é só do MCP).

### Empresas e programas

| Método e rota | Corpo / parâmetros | Resposta |
| --- | --- | --- |
| `GET /empresas` | `?busca=` | `EmpresaResumo[]`: id, nome, sigla, segmento, tamanhoTime, programaAtual {id, nome, status}, acoes {total, realizadas}, proximaAcao {nome, inicio} \| null, adesao (0–1 \| null), estresseVariacao (número \| null \| "suprimido") |
| `POST /empresas` | nome, sigla?, segmento?, cidade?, tamanhoTime?, modeloTrabalho?, observacoes? | `Empresa` |
| `GET /empresas/:id` | | `Empresa` + programas[] |
| `PATCH /empresas/:id` | campos parciais | `Empresa` |
| `POST /empresas/:id/programas` | nome, objetivo?, inicio?, fim?, status? | `Programa` |
| `PATCH /programas/:id` | campos parciais (`minimoRespostas` ≥ 5) | `Programa` |
| `GET /programas/:id/indicadores` | | `IndicadorExterno[]` |
| `POST /programas/:id/indicadores` | nome, valor, dataRef, fonte? | `IndicadorExterno` |

### Ações e coletas

| Método e rota | Corpo / parâmetros | Resposta |
| --- | --- | --- |
| `GET /acoes` | `?empresaId=&programaId=&momento=todas\|proximas\|realizadas&tipo=` | `AcaoLinha[]`: id, inicio, nome, tipo, formato, empresa {id, nome}, programa {id, nome}, coletasResumo (texto + status), respostas |
| `POST /programas/:id/acoes` | nome, tipo, formato, inicio?, duracaoMin?, lugares, local?, tema?, ordem? | `Acao` |
| `GET /acoes/:id` | | `Acao` + coletas[] com status, link, respostas, lugares |
| `PATCH /acoes/:id` | campos parciais | `Acao` |
| `POST /acoes/:id/coletas` | formularioId (usa a última versão publicada), momento, abreEm?, fechaEm?, pareia?, consentimentoTexto?, limiteRespostas? | `Coleta` com `link` |
| `PATCH /coletas/:id` | `{ acao: "abrir" \| "fechar" \| "reabrir" }` ou abreEm, fechaEm | `Coleta` |
| `GET /coletas/:id/qr` | `?formato=png\|svg&tamanho=` | imagem |

### Formulários e métricas

| Método e rota | Corpo / parâmetros | Resposta |
| --- | --- | --- |
| `GET /formularios` | `?modelo=true` | lista com versão publicada atual e se há rascunho |
| `POST /formularios` | nome, descricao?, momentoPadrao?, `aPartirDe?` (id de modelo) | `Formulario` com rascunho v1 |
| `GET /formularios/:id` | | `Formulario` + versaoPublicada + rascunho (perguntas) |
| `PUT /formularios/:id/rascunho` | perguntas[] (ordem, texto, ajuda?, tipo, opcoes?, obrigatoria, metricaId?, demografica) | rascunho salvo |
| `POST /formularios/:id/publicar` | | nova versão publicada |
| `GET /metricas` | `?dominio=` | `Metrica[]` com `usadaEm` (número de perguntas) |
| `POST /metricas` | chave, nome, descricao?, tipoEscala, minimo?, maximo?, sentido, unidade?, dominio, opcoes? | `Metrica` |
| `PATCH /metricas/:id` | nome, descricao (escala e sentido só se não travada) | `Metrica` ou 409 |

### Resultados

Todas chamam as funções da spec 06 e repassam `suprimido` sem recalcular.

| Método e rota | Parâmetros | Resposta |
| --- | --- | --- |
| `GET /resultados/inicio` | | coletasAbertas[], proximasAcoes[], ultimoResultado, panorama {respostasPorSemana[], estresse {antes, depois, variacao}, adesaoPorPrograma[]} |
| `GET /resultados/empresas/:id` | `?metrica=chave` (sem ela, a métrica principal da empresa) | `PanoramaEmpresa`: numeros, comoOTimeChega[], comparacao, programas[] lado a lado, indicadoresExternos[] |
| `GET /resultados/programas/:id` | | `PanoramaPrograma`: numeros, diagnosticoFechamento {estado, itens[]}, encontros[], efeitoMedio[], adesao[], praticas[], falas[] |
| `GET /resultados/acoes/:id` | | `ResultadosAcao`: antesDepois {estado, itens[]} e coletas[] com `resultado` (null enquanto a coleta não fecha) |
| `GET /relatorio/pedido` | `?programaId=` | `{ texto }`: pedido pronto para colar no Claude |

### Configurações

| Método e rota | Corpo | Resposta |
| --- | --- | --- |
| `GET /configuracoes` / `PUT /configuracoes` | consentimentoPadrao, retencaoMeses | `Configuracoes` (inclui `programas[]` com o mínimo de respostas de cada um) |

Não há rotas de token do MCP: o Claude se conecta por OAuth (spec 07).

## Formulário público (`/api/publico`)

Sem login. Nunca devolve id de empresa, de programa ou de resposta.

### `GET /saude`

`{ "ok": true }`. Rota leve para o ping a cada 3 dias (spec 09).

### `GET /c/:token`

```json
{
  "coleta": {
    "status": "aberta",
    "empresaNome": "Hexagon",
    "programaNome": "Rotina Fluida",
    "acaoNome": "Encontro Regular",
    "momento": "pre",
    "programaRef": "q3Lk8x...",
    "pareia": true,
    "consentimento": "Suas respostas são anônimas..."
  },
  "perguntas": [
    { "id": "…", "ordem": 1, "texto": "Como está seu nível de estresse agora?", "ajuda": null, "tipo": "escala_0_10", "obrigatoria": true, "opcoes": null, "rotulos": { "min": "nada estressado", "max": "muito" } }
  ]
}
```

- `status` `agendada` ou `fechada`: a página mostra uma mensagem gentil e não lista perguntas.
- `programaRef` é a chave que o navegador usa para guardar o identificador do aparelho (spec 05).

### `POST /c/:token/respostas`

```json
{
  "aparelho": "6f1c9c1e-0f7b-4a0e-9a31-2b7c8f0d4e11",
  "duracaoSeg": 48,
  "itens": [
    { "perguntaId": "…", "valorNum": 6 },
    { "perguntaId": "…", "valorOpcoes": ["respiracao", "aromaterapia"] },
    { "perguntaId": "…", "valorTexto": "Consegui parar antes de dormir." }
  ]
}
```

Validação: coleta aberta; limite de respostas; cada pergunta pertence à versão da coleta; obrigatórias presentes; valor dentro da escala e das opções; texto livre até 1.000 caracteres.

Resposta `201`:

```json
{ "aparelho": "6f1c9c1e-0f7b-4a0e-9a31-2b7c8f0d4e11", "proximaAcao": { "nome": "Encontro Habitar", "inicio": "2026-12-01T14:30:00Z" } }
```

- Se `aparelho` não veio ou não é UUID v4, o backend gera um novo e devolve.
- O backend grava só `hmac_sha256(aparelho, programa.segredo_pareamento)`.
