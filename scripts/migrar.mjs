#!/usr/bin/env node
/**
 * Aplica as migrações do Ninho num banco remoto (decisão de 03/12/2026, docs/RUNBOOK.md §2).
 *
 * O projeto Supabase é o mesmo do Sabiá, e o histórico do `supabase db push` é um só por projeto: cada repositório
 * acusaria as versões do outro. Por isso o Ninho não usa `supabase db push` em produção. Este script anota o que já
 * rodou na tabela `ninho_migracoes.aplicadas`, que é só do Ninho, e não toca em `supabase_migrations`.
 * Localmente, `supabase start` / `supabase db reset` continuam aplicando as migrações como sempre.
 *
 * Uso:
 *   NINHO_MIGRAR_DB_URL='postgresql://postgres...:5432/postgres' npm run db:migrar              # lista o que falta
 *   NINHO_MIGRAR_DB_URL='...' npm run db:migrar -- --aplicar                                    # aplica o que falta
 *   NINHO_MIGRAR_DB_URL='...' npm run db:migrar -- --seed                                       # roda supabase/seed.sql (idempotente)
 *
 * Use a conexão do usuário `postgres` (direta ou pooler em modo sessão, porta 5432), nunca a do `ninho_api`.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = join(RAIZ, 'supabase', 'migrations');
const SEED = join(RAIZ, 'supabase', 'seed.sql');
const PADRAO = /^(\d{14})_[a-z0-9_]+\.sql$/;
const TRAVA = 4_820_731; // pg_advisory_lock: impede duas execuções ao mesmo tempo

const args = new Set(process.argv.slice(2));
const aplicar = args.has('--aplicar');
const seed = args.has('--seed');
for (const a of args) {
  if (!['--aplicar', '--seed'].includes(a)) sair(`Opção desconhecida: ${a}. Use --aplicar ou --seed.`);
}

const url = process.env.NINHO_MIGRAR_DB_URL;
if (!url) sair('Defina NINHO_MIGRAR_DB_URL com a conexão do usuário postgres (porta 5432).');
if (/ninho_api/.test(url)) sair('NINHO_MIGRAR_DB_URL aponta para o ninho_api. Migrações rodam com o usuário postgres.');

function sair(mensagem, codigo = 1) {
  console.error(mensagem);
  process.exit(codigo);
}

const sha256 = (texto) => createHash('sha256').update(texto).digest('hex');

async function lerMigracoes() {
  const nomes = (await readdir(PASTA)).filter((n) => n.endsWith('.sql')).sort();
  const invalidos = nomes.filter((n) => !PADRAO.test(n));
  if (invalidos.length) sair(`Nome fora do padrão AAAAMMDDHHMMSS_descricao.sql: ${invalidos.join(', ')}`);
  return Promise.all(
    nomes.map(async (nome) => {
      const conteudo = await readFile(join(PASTA, nome), 'utf8');
      return { versao: nome.match(PADRAO)[1], nome, conteudo, hash: sha256(conteudo) };
    }),
  );
}

// Avisos "already exists, skipping" / "does not exist, skipping" são esperados (comandos idempotentes) e ficam de fora.
const mostrarAviso = (n) => {
  if (!/, skipping$/.test(n.message)) console.log(`  aviso do banco: ${n.message}`);
};
const sql = postgres(url, { max: 1, onnotice: mostrarAviso, connection: { application_name: 'ninho-migrar' } });

try {
  const [{ banco, usuario }] = await sql`select current_database() as banco, current_user as usuario`;
  console.log(`Banco: ${banco} · usuário: ${usuario}`);

  await sql`select pg_advisory_lock(${TRAVA})`;

  await sql.unsafe(`
    create schema if not exists ninho_migracoes;
    revoke all on schema ninho_migracoes from public;
    create table if not exists ninho_migracoes.aplicadas (
      versao      text primary key,
      nome        text not null,
      sha256      text not null,
      aplicada_em timestamptz not null default now()
    );
    revoke all on all tables in schema ninho_migracoes from public;
  `);
  // anon e authenticated existem no Supabase; num Postgres puro, ignora.
  await sql.unsafe(`
    do $$ begin
      revoke all on schema ninho_migracoes from anon, authenticated;
      revoke all on all tables in schema ninho_migracoes from anon, authenticated;
    exception when undefined_object then null; end $$;
  `);

  const migracoes = await lerMigracoes();
  const aplicadas = new Map((await sql`select versao, nome, sha256 from ninho_migracoes.aplicadas`).map((l) => [l.versao, l]));

  // Migração já aplicada não muda (CLAUDE.md): avisa se o arquivo foi editado depois.
  const alteradas = migracoes.filter((m) => aplicadas.has(m.versao) && aplicadas.get(m.versao).sha256 !== m.hash);
  for (const m of alteradas) console.warn(`ATENÇÃO: ${m.nome} mudou depois de aplicada. Crie uma migração nova em vez de editar.`);

  const desconhecidas = [...aplicadas.keys()].filter((v) => !migracoes.some((m) => m.versao === v));
  for (const v of desconhecidas) console.warn(`ATENÇÃO: a versão ${v} está aplicada no banco mas não existe em supabase/migrations.`);

  const pendentes = migracoes.filter((m) => !aplicadas.has(m.versao));
  console.log(`${aplicadas.size} aplicada(s), ${pendentes.length} pendente(s).`);
  for (const m of pendentes) console.log(`  pendente: ${m.nome}`);

  if (pendentes.length && !aplicar) {
    console.log('\nNada foi alterado. Para aplicar, rode de novo com --aplicar.');
  }

  if (aplicar) {
    for (const m of pendentes) {
      process.stdout.write(`Aplicando ${m.nome}... `);
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(m.conteudo);
          await tx`insert into ninho_migracoes.aplicadas (versao, nome, sha256) values (${m.versao}, ${m.nome}, ${m.hash})`;
        });
        console.log('ok');
      } catch (e) {
        console.log('ERRO');
        sair(`\n${m.nome} falhou e foi desfeita (as anteriores ficaram aplicadas):\n${e.message}`);
      }
    }
    if (pendentes.length) console.log('Migrações aplicadas.');
  }

  if (seed) {
    if (!aplicar && pendentes.length) sair('Há migrações pendentes. Aplique-as antes do seed (--aplicar --seed).');
    // Só o seed.sql (catálogo e modelos). O seed.dev.sql tem dados fictícios e a senha local do ninho_api.
    const textoSeed = await readFile(SEED, 'utf8');
    process.stdout.write('Rodando supabase/seed.sql... ');
    await sql.begin((tx) => tx.unsafe(textoSeed));
    console.log('ok');
  }
} finally {
  await sql.end();
}
