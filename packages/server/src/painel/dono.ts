import { sql } from '../comum/db.js';
import { ErroNinho } from '../comum/erros.js';

/**
 * Conferência de dono para as rotas de escrita (spec 01: "a api confere o owner_id em cada consulta").
 * 404 se não existe; 403 se é de outra dona.
 */
async function conferir(linhas: { ownerId: string | null }[], owner: string, oque: string) {
  const [l] = linhas;
  if (!l) throw new ErroNinho('nao_encontrado', `${oque} não encontrada.`);
  if (l.ownerId !== owner) throw new ErroNinho('sem_permissao');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function idValido(id: string, oque = 'Item'): string {
  if (!UUID.test(id)) throw new ErroNinho('nao_encontrado', `${oque} não encontrado.`);
  return id;
}

export async function garantirEmpresa(owner: string, id: string) {
  idValido(id, 'Empresa');
  await conferir(await sql()`select owner_id from ninho.empresas where id = ${id}`, owner, 'Empresa');
}

export async function garantirPrograma(owner: string, id: string) {
  idValido(id, 'Programa');
  await conferir(
    await sql()`select e.owner_id from ninho.programas p join ninho.empresas e on e.id = p.empresa_id where p.id = ${id}`,
    owner,
    'Programa',
  );
}

export async function garantirAcao(owner: string, id: string) {
  idValido(id, 'Ação');
  await conferir(
    await sql()`
      select e.owner_id from ninho.acoes a
      join ninho.programas p on p.id = a.programa_id join ninho.empresas e on e.id = p.empresa_id
      where a.id = ${id}`,
    owner,
    'Ação',
  );
}

export async function garantirColeta(owner: string, id: string) {
  idValido(id, 'Coleta');
  await conferir(
    await sql()`
      select e.owner_id from ninho.coletas c join ninho.acoes a on a.id = c.acao_id
      join ninho.programas p on p.id = a.programa_id join ninho.empresas e on e.id = p.empresa_id
      where c.id = ${id}`,
    owner,
    'Coleta',
  );
}

/** Modelos (sem dona) podem ser lidos e copiados por qualquer usuária; só a dona edita. */
export async function garantirFormulario(owner: string, id: string, modo: 'ler' | 'editar') {
  idValido(id, 'Formulário');
  const [f] = await sql()`select owner_id, modelo from ninho.formularios where id = ${id}`;
  if (!f) throw new ErroNinho('nao_encontrado', 'Formulário não encontrado.');
  if (f.ownerId === owner) return;
  if (modo === 'ler' && f.modelo && f.ownerId === null) return;
  if (f.modelo && f.ownerId === null) throw new ErroNinho('conflito', 'Modelos não são editados. Crie um formulário a partir dele.');
  throw new ErroNinho('sem_permissao');
}

/** Só as chaves definidas, para PATCH parcial. */
export function definidos<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
