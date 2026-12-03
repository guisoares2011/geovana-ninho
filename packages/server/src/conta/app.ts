import type { EmailOtpType } from '@supabase/supabase-js';
import { Hono, type Context } from 'hono';
import {
  AutorizacaoOAuth,
  DecisaoOAuth,
  DecisaoOAuthFeita,
  Entrar,
  LinkEnviado,
  PedirLink,
  SessaoAtual,
  caminhoSeguro,
} from '../comum/contratos.js';
import { ErroNinho } from '../comum/erros.js';
import { corpo, naoEncontrada, responder, tratarErro } from '../comum/http.js';
import { authIndisponivel, exigirMesmaOrigem, nomeDoUsuario, supabaseDaRequisicao, usuarioDoCookie } from '../comum/sessao.js';

type ErroAuth = { status?: number; name?: string; message?: string; code?: string } | null;

/** Erro do Supabase Auth vira código da spec 03, sem mensagem interna. */
function erroDoAuth(e: ErroAuth, padrao: ErroNinho): ErroNinho {
  if (authIndisponivel(e)) return new ErroNinho('erro_interno');
  if (e?.status === 429 || e?.code === 'over_request_rate_limit' || e?.code === 'over_email_send_rate_limit') {
    return new ErroNinho('muitas_requisicoes', 'Muitas tentativas. Espere alguns minutos.');
  }
  if (e?.code === 'email_not_confirmed') return new ErroNinho('nao_autenticado', 'Confirme o e-mail antes de entrar.');
  return padrao;
}

function usuariaDe(user: { id: string; email?: string | null } & Parameters<typeof nomeDoUsuario>[0]) {
  return { id: user.id, email: user.email ?? null, nome: nomeDoUsuario(user) };
}

function origemDe(c: Context): string {
  return new URL(c.req.url).origin;
}

/**
 * Sessão do painel (`/api/sessao`) e consentimento OAuth do MCP (`/api/oauth`), no padrão do Sabiá:
 * o login acontece aqui, e a sessão fica em cookies httpOnly (decisão de 03/12/2026, spec 09).
 */
export function criarApp() {
  const app = new Hono().basePath('/api');
  app.onError(tratarErro);
  app.notFound(naoEncontrada);
  app.use('*', exigirMesmaOrigem());
  app.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.get('/sessao', async (c) => {
    const usuario = await usuarioDoCookie(c);
    return responder(c, SessaoAtual, { usuaria: usuario ? usuariaDe(usuario) : null });
  });

  app.post('/sessao/entrar', async (c) => {
    const { email, senha } = await corpo(c, Entrar);
    const supabase = supabaseDaRequisicao(c);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error || !data.user) throw erroDoAuth(error, new ErroNinho('nao_autenticado', 'E-mail ou senha não conferem.'));
    return responder(c, SessaoAtual, { usuaria: usuariaDe(data.user) });
  });

  app.post('/sessao/link', async (c) => {
    const { email, proximo } = await corpo(c, PedirLink);
    const supabase = supabaseDaRequisicao(c);
    const destino = new URL('/api/sessao/confirmar', origemDe(c));
    if (proximo) destino.searchParams.set('next', proximo);
    // PKCE: o código de verificação fica num cookie; o link precisa ser aberto no mesmo navegador.
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: destino.toString() },
    });
    // Conta inexistente também responde "enviado": não revela quem tem acesso.
    if (error && (authIndisponivel(error) || error.status === 429)) throw erroDoAuth(error, new ErroNinho('erro_interno'));
    return responder(c, LinkEnviado, { enviado: true });
  });

  /** Destino do link mágico (e-mail). Troca `code` (PKCE) ou `token_hash` pela sessão, como o /auth/confirm do Sabiá. */
  app.get('/sessao/confirmar', async (c) => {
    const proximo = c.req.query('next');
    const destino = caminhoSeguro(proximo) ? proximo : '/';
    const code = c.req.query('code');
    const tokenHash = c.req.query('token_hash');
    const tipo = c.req.query('type') as EmailOtpType | undefined;
    const supabase = supabaseDaRequisicao(c);
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : tokenHash && tipo
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo })
        : { error: new Error('sem código') };
    if (error) {
      console.error(JSON.stringify({ rota: 'sessao.confirmar', erro: (error as ErroAuth)?.code ?? error.message }));
      return c.redirect(`/entrar?erro=link&next=${encodeURIComponent(destino)}`, 303);
    }
    return c.redirect(destino, 303);
  });

  app.post('/sessao/sair', async (c) => {
    const supabase = supabaseDaRequisicao(c);
    // Só esta sessão: não derruba o Sabiá nem o conector do Claude.
    await supabase.auth.signOut({ scope: 'local' });
    return c.body(null, 204);
  });

  // Consentimento OAuth (tela /oauth/consent): exige a sessão da Geovana.
  app.use('/oauth/*', async (c, next) => {
    if (!(await usuarioDoCookie(c))) throw new ErroNinho('nao_autenticado');
    await next();
  });

  app.get('/oauth/autorizacoes/:id', async (c) => {
    const id = c.req.param('id').trim();
    const supabase = supabaseDaRequisicao(c);
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
    if (error || !data) {
      if (authIndisponivel(error)) throw new ErroNinho('erro_interno');
      throw new ErroNinho('nao_encontrado', 'Esse pedido expirou. Volte ao Claude e tente conectar de novo.');
    }
    const d = data as {
      redirect_url?: string | null;
      client?: { name?: string | null; uri?: string | null } | null;
      user?: { email?: string | null } | null;
    };
    return responder(c, AutorizacaoOAuth, {
      cliente: { nome: d.client?.name ?? null, uri: d.client?.uri ?? null },
      email: d.user?.email ?? null,
      redirecionar: d.redirect_url ?? null,
    });
  });

  app.post('/oauth/autorizacoes/:id/decisao', async (c) => {
    const id = c.req.param('id').trim();
    const { decisao } = await corpo(c, DecisaoOAuth);
    const supabase = supabaseDaRequisicao(c);
    const { data, error } =
      decisao === 'aprovar'
        ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
        : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (error || !data?.redirect_url) {
      console.error(JSON.stringify({ rota: 'oauth.decisao', etapa: decisao, codigo: (error as ErroAuth)?.code ?? 'sem_redirect' }));
      throw authIndisponivel(error) ? new ErroNinho('erro_interno') : new ErroNinho('conflito', 'Não deu para concluir agora. Tente de novo em instantes.');
    }
    return responder(c, DecisaoOAuthFeita, { redirecionar: data.redirect_url });
  });

  return app;
}
