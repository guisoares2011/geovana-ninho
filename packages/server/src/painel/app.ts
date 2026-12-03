import { Hono } from 'hono';
import { exigirSessao } from '../comum/auth.js';
import { naoEncontrada, tratarErro } from '../comum/http.js';
import { cadastros } from './rotas/cadastros.js';
import { coletas } from './rotas/coletas.js';
import { configuracoes } from './rotas/configuracoes.js';
import { formularios } from './rotas/formularios.js';
import { resultados } from './rotas/resultados.js';
import type { Ambiente } from './tipos.js';

/** Painel da Geovana em `/api` (spec 03). Toda rota exige o JWT da sessão. */
export function criarApp() {
  const app = new Hono<Ambiente>().basePath('/api');
  app.onError(tratarErro);
  app.notFound(naoEncontrada);

  app.use('*', async (c, next) => {
    c.set('sessao', await exigirSessao(c.req.header('Authorization')));
    await next();
  });

  app.route('/', cadastros);
  app.route('/', coletas);
  app.route('/', formularios);
  app.route('/', resultados);
  app.route('/', configuracoes);
  return app;
}
