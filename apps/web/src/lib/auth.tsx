/**
 * Login da Geovana. O supabase-js serve só para entrar, sair e obter o JWT (CLAUDE.md, regra 1).
 */
import { createClient, type Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { definirProvedorDeToken } from './api.ts';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const supabase = createClient(url ?? 'http://localhost:54321', anon ?? 'sem-chave', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Consentimento OAuth 2.1 do Supabase Auth, usado quando o Claude conecta ao MCP do Ninho. */
export const oauth = {
  obterDetalhes: (id: string) => supabase.auth.oauth.getAuthorizationDetails(id),
  aprovar: (id: string) => supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }),
  recusar: (id: string) => supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true }),
};

definirProvedorDeToken(
  async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  },
  () => {
    void supabase.auth.signOut({ scope: 'local' });
  },
);

type EstadoAuth = {
  carregando: boolean;
  sessao: Session | null;
  entrarComSenha: (email: string, senha: string) => Promise<string | null>;
  enviarLinkMagico: (email: string, proximo?: string) => Promise<string | null>;
  sair: () => Promise<void>;
};

const ContextoAuth = createContext<EstadoAuth | null>(null);

function traduzir(mensagem: string): string {
  if (/invalid login credentials/i.test(mensagem)) return 'E-mail ou senha não conferem.';
  if (/email not confirmed/i.test(mensagem)) return 'Confirme o e-mail antes de entrar.';
  if (/rate limit|too many/i.test(mensagem)) return 'Muitas tentativas. Espere alguns minutos.';
  if (/signups not allowed|user not found/i.test(mensagem)) return 'Este e-mail não tem acesso ao Ninho.';
  return 'Não foi possível entrar agora. Tente de novo.';
}

export function ProvedorAuth({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return;
      setSessao(data.session);
      setCarregando(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova));
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const valor = useMemo<EstadoAuth>(
    () => ({
      carregando,
      sessao,
      async entrarComSenha(email, senha) {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        return error ? traduzir(error.message) : null;
      },
      async enviarLinkMagico(email, proximo) {
        const destino = proximo && caminhoSeguro(proximo) ? `${window.location.origin}${proximo}` : window.location.origin;
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false, emailRedirectTo: destino },
        });
        return error ? traduzir(error.message) : null;
      },
      async sair() {
        await supabase.auth.signOut();
      },
    }),
    [carregando, sessao],
  );

  return <ContextoAuth.Provider value={valor}>{children}</ContextoAuth.Provider>;
}

export function useAuth(): EstadoAuth {
  const ctx = useContext(ContextoAuth);
  if (!ctx) throw new Error('useAuth fora do ProvedorAuth');
  return ctx;
}

export function iniciais(email: string | undefined, nome?: string): string {
  const base = (nome ?? email ?? '').trim();
  if (!base) return 'N';
  const partes = base.split(/[\s@._-]+/).filter(Boolean);
  const letras = partes.length >= 2 ? `${partes[0]![0]}${partes[1]![0]}` : base.slice(0, 2);
  return letras.toUpperCase();
}

/** Só aceita caminhos internos (`/algo`), nunca `//outro-site` nem URLs absolutas. */
export function caminhoSeguro(caminho: string | null | undefined): caminho is string {
  return typeof caminho === 'string' && caminho.startsWith('/') && !caminho.startsWith('//') && !caminho.includes('\\');
}
