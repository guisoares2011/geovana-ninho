import { Hono } from 'hono';
import QRCode from 'qrcode';
import type { PendingQuery, Row } from 'postgres';
import { CONSENTIMENTO_PADRAO, Coleta, ColetaAtualizar, ColetaCriar, ParametrosQr } from '../../comum/contratos.js';
import { auditar } from '../../comum/auditoria.js';
import { sql } from '../../comum/db.js';
import { ErroNinho } from '../../comum/erros.js';
import { linkColeta } from '../../comum/links.js';
import { consulta, corpo, responder } from '../../comum/http.js';
import { garantirAcao, garantirColeta, garantirFormulario } from '../dono.js';
import { ATOR_PAINEL, type Ambiente } from '../tipos.js';

/** Coletas com status, link, respostas e lugares (spec 03). `onde` é um fragmento SQL sobre `c`. */
export async function buscarColetas(onde: PendingQuery<Row[]>) {
  const linhas = await sql()`
    select c.id, c.acao_id, v.formulario_id, f.nome as formulario_nome, c.versao_id, v.numero as versao_numero,
           c.momento, c.token, c.abre_em, c.fecha_em, ninho.status_coleta(c) as status, c.status_manual,
           c.pareia, c.consentimento_texto, c.limite_respostas, a.lugares, c.created_at,
           (select count(*)::int from ninho.respostas r where r.coleta_id = c.id) as respostas
    from ninho.coletas c
    join ninho.formulario_versoes v on v.id = c.versao_id
    join ninho.formularios f on f.id = v.formulario_id
    join ninho.acoes a on a.id = c.acao_id
    where ${onde}
    order by c.created_at`;
  return linhas.map((l) => ({ ...l, token: l.token as string, link: linkColeta(l.token as string) }));
}

async function umaColeta(id: string) {
  const [c] = await buscarColetas(sql()`c.id = ${id}`);
  if (!c) throw new ErroNinho('nao_encontrado', 'Coleta não encontrada.');
  return c;
}

/** Consentimento padrão da dona, criando a linha de configurações na primeira vez. */
export async function consentimentoPadrao(owner: string): Promise<string> {
  const [cfg] = await sql()`
    insert into ninho.configuracoes (owner_id, consentimento_padrao) values (${owner}, ${CONSENTIMENTO_PADRAO})
    on conflict (owner_id) do update set owner_id = excluded.owner_id
    returning consentimento_padrao`;
  return (cfg?.consentimentoPadrao as string) ?? CONSENTIMENTO_PADRAO;
}

export const coletas = new Hono<Ambiente>();

coletas.post('/acoes/:id/coletas', async (c) => {
  const { userId } = c.get('sessao');
  const acaoId = c.req.param('id');
  await garantirAcao(userId, acaoId);
  const dados = await corpo(c, ColetaCriar);
  await garantirFormulario(userId, dados.formularioId, 'ler');

  const [versao] = await sql()`
    select id from ninho.formulario_versoes
    where formulario_id = ${dados.formularioId} and publicada_em is not null
    order by numero desc limit 1`;
  if (!versao) throw new ErroNinho('conflito', 'Publique o formulário antes de abrir uma coleta.');

  const consentimento = dados.consentimentoTexto ?? (await consentimentoPadrao(userId));
  const [nova] = await sql()`
    insert into ninho.coletas (acao_id, versao_id, momento, abre_em, fecha_em, pareia, consentimento_texto, limite_respostas)
    values (${acaoId}, ${versao.id}, ${dados.momento}, ${dados.abreEm ?? null}, ${dados.fechaEm ?? null},
            ${dados.pareia ?? true}, ${consentimento}, ${dados.limiteRespostas ?? null})
    returning id`;
  await auditar(ATOR_PAINEL, 'coleta.criar', nova!.id as string, { momento: dados.momento });
  return responder(c, Coleta, await umaColeta(nova!.id as string), 201);
});

coletas.patch('/coletas/:id', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirColeta(userId, id);
  const dados = await corpo(c, ColetaAtualizar);

  if ('acao' in dados) {
    if (dados.acao === 'fechar') {
      await sql()`update ninho.coletas set status_manual = 'fechada' where id = ${id}`;
    } else {
      // Abrir e reabrir: abre agora e tira o fechamento que já passou; a janela futura continua valendo.
      await sql()`
        update ninho.coletas set
          status_manual = null,
          abre_em = least(coalesce(abre_em, now()), now()),
          fecha_em = case when fecha_em <= now() then null else fecha_em end
        where id = ${id}`;
    }
    await auditar(ATOR_PAINEL, `coleta.${dados.acao}`, id);
  } else {
    const datas = dados as Extract<typeof dados, { abreEm?: unknown }>;
    const [atual] = await sql()`select abre_em, fecha_em from ninho.coletas where id = ${id}`;
    const abreEm = datas.abreEm !== undefined ? datas.abreEm : atual?.abreEm;
    const fechaEm = datas.fechaEm !== undefined ? datas.fechaEm : atual?.fechaEm;
    if (abreEm && fechaEm && new Date(abreEm as string) >= new Date(fechaEm as string)) {
      throw new ErroNinho('entrada_invalida', 'O fechamento precisa ser depois da abertura.', {
        fechaEm: ['O fechamento precisa ser depois da abertura.'],
      });
    }
    await sql()`update ninho.coletas set abre_em = ${abreEm ?? null}, fecha_em = ${fechaEm ?? null}, status_manual = null where id = ${id}`;
    await auditar(ATOR_PAINEL, 'coleta.janela', id, { abreEm, fechaEm });
  }
  return responder(c, Coleta, await umaColeta(id));
});

coletas.get('/coletas/:id/qr', async (c) => {
  const { userId } = c.get('sessao');
  const id = c.req.param('id');
  await garantirColeta(userId, id);
  const { formato, tamanho } = consulta(c, ParametrosQr);
  const coleta = await umaColeta(id);
  const opcoes = { margin: 2, width: tamanho, errorCorrectionLevel: 'M' as const, color: { dark: '#22495AFF', light: '#FFFFFFFF' } };
  await auditar(ATOR_PAINEL, 'coleta.exportar_qr', id, { formato });

  const nome = `ninho-coleta-${coleta.token}.${formato}`;
  c.header('Content-Disposition', `inline; filename="${nome}"`);
  c.header('Cache-Control', 'private, max-age=300');
  if (formato === 'svg') {
    const svg = await QRCode.toString(coleta.link, { ...opcoes, type: 'svg' });
    return c.body(svg, 200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
  }
  const png: Uint8Array = await QRCode.toBuffer(coleta.link, { ...opcoes, type: 'png' });
  return c.body(new Uint8Array(png).buffer as ArrayBuffer, 200, { 'Content-Type': 'image/png' });
});
