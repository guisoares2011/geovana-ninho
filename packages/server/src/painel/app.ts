import { Hono } from 'hono';
import { ErroNinho } from '../comum/erros.js';
import { naoEncontrada, tratarErro } from '../comum/http.js';
import { exigirMesmaOrigem, sessaoDoUsuario, usuarioDoCookie } from '../comum/sessao.js';
import { cadastros } from './rotas/cadastros.js';
import { coletas } from './rotas/coletas.js';
import { configuracoes } from './rotas/configuracoes.js';
import { formularios } from './rotas/formularios.js';
import { resultados } from './rotas/resultados.js';
import type { Ambiente } from './tipos.js';

/**
 * Painel da Geovana em `/api` (spec 03). Toda rota exige o cookie de sessão (renovado aqui quando vence)
 * e, para mudar algo, a mesma origem (CSRF).
 */
export function criarApp() {
  const app = new Hono<Ambiente>().basePath('/api');
  app.onError(tratarErro);
  app.notFound(naoEncontrada);

  app.use('*', exigirMesmaOrigem());
  app.use('*', async (c, next) => {
    const usuario = await usuarioDoCookie(c);
    if (!usuario) throw new ErroNinho('nao_autenticado');
    c.set('sessao', sessaoDoUsuario(usuario));
    await next();
  });

  app.route('/', cadastros);
  app.route('/', coletas);
  app.route('/', formularios);
  app.route('/', resultados);
  app.route('/', configuracoes);
  return app;
}
