import { Hono } from 'hono';
import { FormularioPublico, RespostaEnviada, RespostaEnvio, TokenColeta, UUID_V4 } from '../comum/contratos.js';
import { chaveLimite, ipDaRequisicao, novoAparelho } from '../comum/anonimato.js';
import { env } from '../comum/ambiente.js';
import { sql } from '../comum/db.js';
import { ErroNinho } from '../comum/erros.js';
import { corpo, naoEncontrada, responder, tratarErro } from '../comum/http.js';

export const LIMITE_ENVIOS_POR_HORA = 20;

function tokenValido(token: string): string {
  if (!TokenColeta.safeParse(token).success) throw new ErroNinho('coleta_inexistente');
  return token;
}

/**
 * Formulário público (spec 03 e 05). Nunca devolve id de empresa, programa ou resposta,
 * e não grava IP, user agent nem o UUID puro do aparelho. Fica em `/api/publico`.
 */
export function criarApp() {
  const app = new Hono().basePath('/api/publico');
  app.onError(tratarErro);
  app.notFound(naoEncontrada);

  // Rota leve para o ping a cada 3 dias que evita a pausa do projeto gratuito (spec 09).
  app.get('/saude', async (c) => {
    await sql()`select 1`;
    return c.json({ ok: true });
  });

  app.get('/c/:token', async (c) => {
    const token = tokenValido(c.req.param('token'));
    const [linha] = await sql()`select ninho.fn_coleta_publica(${token}) as dados`;
    c.header('Cache-Control', 'no-store');
    return responder(c, FormularioPublico, linha?.dados);
  });

  app.post('/c/:token/respostas', async (c) => {
    const token = tokenValido(c.req.param('token'));
    const envio = await corpo(c, RespostaEnvio);

    const salt = env('NINHO_IP_SALT');
    if (!salt) throw new ErroNinho('erro_interno');
    const chave = await chaveLimite(ipDaRequisicao(c.req.raw.headers), salt);
    const [limite] = await sql()`select ninho.fn_registrar_envio(${chave}, ${token}, ${LIMITE_ENVIOS_POR_HORA}) as ok`;
    if (!limite?.ok) throw new ErroNinho('muitas_requisicoes');

    // Se o aparelho não veio ou não é UUID v4, gera outro (spec 03). O valor só sai daqui como HMAC.
    const aparelho = envio.aparelho && UUID_V4.test(envio.aparelho) ? envio.aparelho.toLowerCase() : novoAparelho();

    const [linha] = await sql()`
      select ninho.fn_registrar_resposta(${token}, ${aparelho}::uuid, ${envio.duracaoSeg ?? null}, ${sql().json(envio.itens as never)}) as dados`;
    return responder(c, RespostaEnviada, { aparelho, proximaAcao: linha?.dados?.proximaAcao ?? null }, 201);
  });

  return app;
}
