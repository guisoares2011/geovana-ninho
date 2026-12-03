# 09 · Privacidade e segurança

As respostas tratam de saúde e bem-estar, que a LGPD classifica como dado sensível. O Ninho minimiza o que coleta, só mostra agregados e mantém um registro de quem consultou o quê.

## Dados e base legal

- Sem identificação direta (nome, e-mail, telefone, IP). O identificador do aparelho (HMAC por programa) e os campos demográficos podem tornar o dado pseudonimizado, por isso há termo de consentimento antes da primeira pergunta e a participação é voluntária.
- A empresa interagente nunca recebe resposta individual, só o relatório agregado.
- O Ninho é promoção de saúde e prevenção, complementar. Não faz e não se apresenta como diagnóstico de riscos psicossociais da NR-1.

## Retenção

- Respostas brutas (`respostas`, `respostas_itens`) por 36 meses a partir de `enviada_em`; prazo que entra nos próximos contratos (`configuracoes.retencao_meses`).
- Antes de apagar, um job grava os agregados por coleta e métrica numa tabela `ninho.agregados_arquivados` (n, média, mediana, mín., máx.) para que os relatórios antigos continuem possíveis.
- Job mensal (`pg_cron`) que arquiva e apaga o que passou do prazo, registrando na auditoria.

## Estudo científico

Uso dos dados em pesquisa só com termo específico na coleta e aprovação de comitê de ética, alinhados com o CABSIN. Coletas para pesquisa ganham um campo `finalidade_pesquisa boolean` (a adicionar quando o termo existir).

## Segurança

- Schema `ninho` fora da API REST; RLS ligado sem políticas; permissões revogadas de `anon` e `authenticated` (spec 02).
- Nem a service role key nem a senha do `postgres` vão para a Vercel. O backend usa a connection string do papel `ninho_api` (`NINHO_DB_URL`, variável sensível na Vercel), que só alcança o schema `ninho` (spec 02). Nada disso vai para o front nem para o repositório.
- Sessão do painel em cookies httpOnly, `SameSite=Lax` e `Secure` em https, gravados pelo backend. O JavaScript do front não lê token e não guarda nada de sessão no `localStorage` (decisão de 03/12/2026).
- Sessão validada no Supabase Auth em toda rota da `api`; dono conferido em toda consulta.
- CSRF: todo pedido que muda algo exige `Origin` igual à origem do Ninho, além do `SameSite=Lax`.
- `SUPABASE_URL` e `SUPABASE_ANON_KEY` ficam só no servidor (sem prefixo `VITE_`); o pacote do front não contém nenhuma chave.
- MCP: OAuth 2.1 do Supabase Auth (spec 07); o acesso é revogado removendo o conector no Claude ou o cliente OAuth no painel do Supabase. Com o registro dinâmico ligado, a Geovana só aprova a tela de consentimento logo depois de clicar em Conectar no Claude.
- Tokens de coleta com 10 caracteres de alfabeto de 54 símbolos (≈ 57 bits): não dá para adivinhar links por força bruta, e o formulário público tem limite de envios.
- Respostas de erro sem detalhe interno.
- Dependências do front sem analytics nem pixels de terceiros na página pública.

## Auditoria

Registrar em `ninho.auditoria`: abrir, fechar e reabrir coleta; publicar formulário; toda chamada de ferramenta do MCP (com ids consultados); exclusões e arquivamentos.

## Backup

O plano gratuito do Supabase não tem backup automático. Fazer `pg_dump --schema=ninho` semanal, cifrado, para um armazenamento privado, e testar a restauração uma vez por trimestre. Ao passar para contratos recorrentes, considerar o plano Pro (backups diários e sem pausa por inatividade).

## Disponibilidade

Projeto gratuito pausa após 7 dias sem atividade. O Sabiá no mesmo projeto ajuda a manter a atividade; agendar mesmo assim um ping a cada 3 dias numa rota leve do formulário público (`GET /api/publico/saude`, que faz um `select 1` no banco).
