import { Hono } from 'hono';
import { Configuracoes, ConfiguracoesSalvar } from '../../comum/contratos.js';
import { sql } from '../../comum/db.js';
import { corpo, responder } from '../../comum/http.js';
import type { Ambiente } from '../tipos.js';
import { consentimentoPadrao } from './coletas.js';

export const configuracoes = new Hono<Ambiente>();

async function carregar(owner: string) {
  await consentimentoPadrao(owner); // cria a linha com o termo padrão na primeira vez
  const [cfg] = await sql()`select consentimento_padrao, retencao_meses from ninho.configuracoes where owner_id = ${owner}`;
  const programas = await sql()`
    select p.id, p.nome, e.nome as empresa_nome, p.minimo_respostas
    from ninho.programas p join ninho.empresas e on e.id = p.empresa_id
    where e.owner_id = ${owner}
    order by e.nome, p.nome`;
  return { ...cfg, programas };
}

configuracoes.get('/configuracoes', async (c) => {
  return responder(c, Configuracoes, await carregar(c.get('sessao').userId));
});

configuracoes.put('/configuracoes', async (c) => {
  const { userId } = c.get('sessao');
  const dados = await corpo(c, ConfiguracoesSalvar);
  await sql()`
    insert into ninho.configuracoes (owner_id, consentimento_padrao, retencao_meses)
    values (${userId}, ${dados.consentimentoPadrao}, ${dados.retencaoMeses})
    on conflict (owner_id) do update
      set consentimento_padrao = excluded.consentimento_padrao, retencao_meses = excluded.retencao_meses, updated_at = now()`;
  return responder(c, Configuracoes, await carregar(userId));
});
