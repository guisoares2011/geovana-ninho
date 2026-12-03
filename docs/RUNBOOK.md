# Runbook do Ninho

Como subir, publicar e operar o Ninho. Front e backend são publicados juntos na Vercel (como o Sabiá). O banco é o projeto Supabase do Sabiá, no schema `ninho`.

## 1. Desenvolvimento local

Pré-requisitos: Node 24 (`.nvmrc`), Docker e [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
npm install
supabase start -x studio,imgproxy,realtime,logflare,vector,supavisor,edge-runtime
cp packages/server/.env.example packages/server/.env   # cole a ANON_KEY de `supabase status`; NINHO_IP_SALT: openssl rand -hex 32
npm run dev:api                                        # backend em http://localhost:8787 (outro terminal)
npm run dev                                            # http://localhost:5173 (o Vite repassa /api para o backend)
```

- `supabase start` aplica as migrações, o `seed.sql` (catálogo e modelos) e o `seed.dev.sql` (dados **fictícios** da Hexagon e da fuse, e a senha local do papel `ninho_api`).
- O backend local conecta como `ninho_api`, igual à produção: erro de permissão aparece já no desenvolvimento.
- Login local: `geovana@ninho.local` / `ninho-dev-123`. O e-mail do link mágico cai no Mailpit (`http://127.0.0.1:54324`).
- O front não precisa de `.env` com chave do Supabase: o login passa pelo backend (`/api/sessao`).
- `supabase db reset` recria o banco do zero.

### Testes

| Comando | O que roda |
| --- | --- |
| `npm run lint` · `npm run typecheck` · `npm test` | ESLint, TypeScript e Vitest (contratos, backend e front) |
| `npm run test:e2e -w @ninho/web` | Playwright do fluxo público em 390 px (API mockada) |
| `supabase test db` | pgTAP: permissões (inclusive do `ninho_api`), travas, página pública, leituras com n = 4, 5 e 6 |
| `NINHO_INTEGRACAO=1 npm test -w @ninho/server` | Inclui a integração do limite de envios (precisa do Supabase local e do `npm run dev:api` no ar) |

## 2. Publicar o banco

O banco é o do projeto Supabase do Sabiá. **Não use `supabase db push` no Ninho.** O histórico de migrações da CLI é um só por projeto e já tem as migrações do Sabiá (`0001`, `0002`); cada repositório acusaria as versões do outro ("Remote migration versions not found in local migrations directory"). **Também não rode `supabase migration repair`**, que apagaria o histórico do Sabiá. As migrações do Ninho são aplicadas pelo `npm run db:migrar`, que anota o que já rodou em `ninho_migracoes.aplicadas` e não toca no histórico do Sabiá (decisão de 03/12/2026).

Pegue a connection string do usuário `postgres` em Supabase › Connect (Direct connection, ou Session pooler, porta 5432) e rode na raiz do repositório:

```bash
export NINHO_MIGRAR_DB_URL='postgresql://postgres.<ref>:<senha do banco>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres'
npm run db:migrar                      # só lista o que falta; não altera nada
npm run db:migrar -- --aplicar --seed  # primeira vez: aplica as migrações e o catálogo de métricas e modelos
```

- Cada migração roda numa transação, junto com o registro dela. Se uma falhar, ela é desfeita, o script para e as anteriores continuam aplicadas. Corrija e rode de novo.
- O script trava contra duas execuções ao mesmo tempo e avisa se um arquivo já aplicado foi editado (não edite: crie uma migração nova).
- `--seed` roda só o `supabase/seed.sql`, que pode ser repetido sem duplicar nada.

Depois, a senha do papel do backend (uma vez; troque quando precisar girar a credencial). Gere a senha com `openssl rand -hex 32` e rode no SQL Editor:

```sql
alter role ninho_api with login password '<senha gerada>';
```

- **Nunca** rode `seed.dev.sql` em produção (ele põe a senha de desenvolvimento no `ninho_api`). O script não roda esse arquivo.
- Settings › API › Exposed schemas continua **sem** `ninho`. O backend fala com o banco pela connection string do `ninho_api`.
- Database › Extensions: confira que o `pg_cron` está ligado e que existe o job `ninho-retencao` (`select jobname from cron.job`). A migração de retenção tenta ligar a extensão e criar o job; se não conseguir, ela só avisa. Nesse caso, ligue o `pg_cron` e rode o bloco `cron.schedule` do arquivo `20261120001800_retencao.sql` no SQL Editor.
- A conta da Geovana é criada em Authentication › Users (cadastro público fechado).
- Se o projeto tiver Edge Functions `api`, `public-api` ou `ninho-mcp` de um deploy antigo do Ninho, apague-as em Edge Functions (o Ninho não usa mais Edge Functions).

### Próximas mudanças de banco

Quando houver migração nova em `supabase/migrations`, rode `npm run db:migrar` para conferir o que vai entrar e depois `npm run db:migrar -- --aplicar`. Faça isso **antes** do deploy na Vercel que depende dela. A senha do `ninho_api` e o seed não se repetem.

## 3. Publicar front e backend (Vercel)

Um projeto na Vercel publica a SPA e a Vercel Function `apps/web/api` (que atende `/api/...` e o metadata OAuth do MCP).

- Importe o repositório. **Root Directory:** `apps/web`, com "Include files outside the root directory" ligado (padrão), porque a função usa `packages/server` e `packages/shared`. Framework Vite; build `npm run build`, saída `dist` (padrão). Node.js 24.x.
- A região das funções fica em `gru1` pelo `vercel.json`; confira em Supabase › Project Settings › General que o banco está em `sa-east-1` (São Paulo). Se estiver em outra região, troque `regions` no `vercel.json` para a mais próxima.
- Variáveis (Production e Preview):

| Variável | Valor |
| --- | --- |
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | chave publishable/anon do projeto (pode ficar como sensível) |
| `NINHO_DB_URL` (sensível) | Supabase › Connect › Transaction pooler (porta 6543), com usuário `ninho_api.<ref>` e a senha do §2. Ex.: `postgresql://ninho_api.<ref>:<senha>@aws-0-sa-east-1.pooler.supabase.com:6543/postgres` |
| `NINHO_IP_SALT` (sensível) | `openssl rand -hex 32` |
| `NINHO_PUBLIC_URL` | `https://ninho.geovanagrassmann.com.br` (no Preview, a URL do preview, se quiser testar links e MCP lá) |

- **Não** configure a service role key nem a senha do `postgres` na Vercel.
- Nenhuma variável do Ninho leva o prefixo `VITE_SUPABASE_`: o front não fala com o Supabase. Se sobrar `VITE_SUPABASE_URL` ou `VITE_SUPABASE_ANON_KEY` de um deploy antigo, apague.
- Domínio `ninho.geovanagrassmann.com.br` em Settings › Domains.
- Authentication › URL Configuration no Supabase: acrescente `https://ninho.geovanagrassmann.com.br/**` às Redirect URLs. Cobre o destino do link mágico (`/api/sessao/confirmar`); enquanto usar a URL `.vercel.app`, acrescente também `https://<projeto>.vercel.app/**`.
- Authentication › Email Templates › Magic Link: o template é do projeto, compartilhado com o Sabiá. O link precisa usar `{{ .ConfirmationURL }}` (ou `{{ .RedirectTo }}` com `token_hash`), e não `{{ .SiteURL }}`; senão o link do Ninho abre o Sabiá.
- Conferência depois do deploy:
  - `curl https://ninho.geovanagrassmann.com.br/api/publico/saude` → `{"ok":true}` (testa função e banco com o `ninho_api`)
  - `curl https://ninho.geovanagrassmann.com.br/.well-known/oauth-protected-resource/api/mcp` → `resource` igual a `https://ninho.geovanagrassmann.com.br/api/mcp`
  - `curl -i https://ninho.geovanagrassmann.com.br/api/empresas` → `401` com `{"erro":{"codigo":"nao_autenticado",...}}`
  - `curl https://ninho.geovanagrassmann.com.br/api/sessao` → `{"usuaria":null}` (testa as variáveis do Supabase no servidor)

## 4. Conectar o Claude (MCP com OAuth, como o Sabiá)

O Claude se conecta ao MCP do Ninho como conector personalizado e age como a Geovana, só com leitura e só com dados agregados. O login é feito pelo OAuth server do Supabase, que manda o navegador para a tela `/oauth/consent`.

### 4.1 OAuth server (painel do Supabase, sem migração)

O projeto é o mesmo do Sabiá, então o OAuth server provavelmente já está ligado:

1. Authentication › OAuth Server: ligado, com registro dinâmico de clientes.
2. **Authorization Path**: é um só por projeto e o Sabiá usa `/oauth/consent` na Site URL dele. Antes de conectar o Ninho, confira qual Site URL o projeto usa:
   - Se a Site URL é a do Sabiá, a tela de consentimento abre no Sabiá. Ela autoriza a mesma conta e o mesmo projeto, então o Ninho funciona assim mesmo. O texto da tela, porém, fala do Sabiá.
   - Para a tela do Ninho aparecer, a Site URL precisaria ser a do Ninho, o que muda o Sabiá. **Decisão pendente com a Geovana**; até lá, mantenha a tela do Sabiá.
3. Não há passo extra para o Ninho no Supabase: o metadata do recurso (`/.well-known/oauth-protected-resource/api/mcp`) aponta o mesmo Auth.

### 4.2 Adicionar o conector no claude.ai

1. claude.ai › Settings › Connectors › Add custom connector.
2. Nome: `Ninho`. URL: `https://ninho.geovanagrassmann.com.br/api/mcp` (aparece também em Configurações › Conectar o Claude).
3. Connect › entrar, se pedir › **Permitir**.

### 4.3 Revogar

- Pelo Claude: Settings › Connectors › remover o conector.
- Pelo Supabase: Authentication › OAuth Server › remover o cliente; ou Authentication › Users › ⋯ › Revoke sessions.

### 4.4 Roteiro de teste em produção

1. Com uma empresa de teste ("TESTE – MCP") e 5 respostas de teste numa coleta, peça ao Claude: "Gere o relatório do programa de teste".
2. Confira que ele chama `listar_programas` e `dados_relatorio`, que os números batem com o painel e que nada com menos de 5 respostas aparece.
3. Remova o conector e confira que a chamada seguinte recebe 401.
4. Apague a empresa de teste pelo banco (as respostas de teste não devem ficar).

## 5. Operação

| Rotina | Onde | O que fazer |
| --- | --- | --- |
| Ping a cada 3 dias | `.github/workflows/ping.yml` | Chama `/api/publico/saude`, que faz um `select 1` no banco. Sem secret; para outro endereço, crie a variável `NINHO_URL` no GitHub |
| Backup semanal | `.github/workflows/backup.yml` | Secrets `SUPABASE_DB_URL` (conexão direta, porta 5432, usuário `postgres`) e `BACKUP_PASSPHRASE`; artefato cifrado guardado por 90 dias |
| Teste de restauração (trimestral) | local | Baixe o artefato, `gpg -d ninho-AAAA-MM-DD.dump.gpg > ninho.dump`, `pg_restore --no-owner -d postgresql://postgres:postgres@127.0.0.1:54322/postgres ninho.dump` num banco local vazio e confira contagens |
| Retenção (mensal) | `pg_cron`, job `ninho-retencao` | Arquiva agregados e apaga respostas com mais de `retencao_meses`; registra `retencao.arquivar` na auditoria |
| Auditoria | `select * from ninho.auditoria order by quando desc` | Abrir/fechar coleta, publicar formulário, QR, pedidos de relatório e toda chamada do MCP |
| Girar a senha do `ninho_api` | SQL Editor + Vercel | `alter role ninho_api with password '<nova>'`, atualize `NINHO_DB_URL` na Vercel e faça redeploy |
| Logs do backend | Vercel › Deployments › Functions / Logs | Erros saem em JSON sem dados pessoais (rota, código, mensagem técnica) |
