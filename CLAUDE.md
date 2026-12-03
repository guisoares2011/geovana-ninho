# CLAUDE.md — Ninho

Leia `README.md` e a spec do assunto em `docs/specs/` antes de mudar qualquer coisa. Se o código e a spec divergirem, pare e pergunte; quando a decisão mudar, atualize a spec e `docs/decisoes.md` no mesmo PR.

## Regras que não se negociam

1. **Front sem regra.** O React só desenha telas e chama o backend em `/api` (Vercel Function, código em `packages/server`). Nada de `supabase.from()`, `rpc()` ou cálculo de métrica no navegador. O front não usa o client do Supabase: o login também passa pelo backend (`/api/sessao`), com a sessão em cookie httpOnly.
2. **Mínimo de 5 respostas.** Toda agregação passa pelas funções SQL do schema `ninho`, que devolvem `suprimido: true` quando n < 5. Nunca recalcular agregados em TypeScript para "contornar" a supressão.
3. **Anonimato.** Não gravar nome, e-mail, telefone, IP, user agent nem geolocalização de quem responde. O identificador do aparelho só é gravado como HMAC.
4. **Formulário publicado é imutável.** Mudança cria nova versão.
5. **Métrica usada não muda escala nem sentido.** Cria-se outra.
6. **MCP somente leitura** e sempre pelas mesmas funções de leitura do painel.

## Convenções

- TypeScript estrito. Schemas Zod em `packages/shared` são a fonte única dos contratos (front e backend importam de lá).
- SQL em migrações versionadas (`supabase/migrations`), uma mudança por arquivo. Testes de banco com pgTAP, incluindo sempre o caso n = 4.
- Textos da interface em pt-BR, no vocabulário da Geovana: "empresa interagente" (nunca "cliente" ou "paciente"), "Vivência [Palavra]", "dores que atende".
- Visual: o mesmo do Sabiá (ver `docs/specs/08-telas-e-design.md`).
- Datas: guardar em UTC (`timestamptz`), mostrar em America/Sao_Paulo.
