/**
 * Sessão da Geovana. O login acontece no backend (`/api/sessao`), que guarda a sessão num cookie httpOnly;
 * o front não usa o client do Supabase nem vê token (CLAUDE.md, regra 1; decisão de 03/12/2026).
 */
import { caminhoSeguro, type Usuaria } from '@ninho/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ErroApi, chamarApi, definirAoNaoAutenticado } from './api.ts';

export { caminhoSeguro };

type EstadoAuth = {
  carregando: boolean;
  sessao: Usuaria | null;
  /** Devolve a mensagem de erro, ou null quando entrou. */
  entrarComSenha: (email: string, senha: string) => Promise<string | null>;
  enviarLinkMagico: (email: string, proximo?: string) => Promise<string | null>;
  sair: () => Promise<void>;
};

const ContextoAuth = createContext<EstadoAuth | null>(null);

function mensagem(e: unknown): string {
  if (e instanceof ErroApi && e.codigo !== 'erro_interno') return e.mensagem;
  return 'Não foi possível entrar agora. Tente de novo.';
}

export function ProvedorAuth({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Usuaria | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    try {
      const { usuaria } = await chamarApi('sessao');
      setSessao(usuaria);
    } catch {
      setSessao(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    definirAoNaoAutenticado(() => setSessao(null));
    void carregar();
  }, [carregar]);

  const valor = useMemo<EstadoAuth>(
    () => ({
      carregando,
      sessao,
      async entrarComSenha(email, senha) {
        try {
          const { usuaria } = await chamarApi('entrar', { corpo: { email, senha } });
          setSessao(usuaria);
          return null;
        } catch (e) {
          return mensagem(e);
        }
      },
      async enviarLinkMagico(email, proximo) {
        try {
          await chamarApi('pedirLink', { corpo: { email, ...(caminhoSeguro(proximo) ? { proximo } : {}) } });
          return null;
        } catch (e) {
          return mensagem(e);
        }
      },
      async sair() {
        try {
          await chamarApi('sair');
        } finally {
          setSessao(null);
        }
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

export function iniciais(email: string | null | undefined, nome?: string | null): string {
  const base = (nome ?? email ?? '').trim();
  if (!base) return 'N';
  const partes = base.split(/[\s@._-]+/).filter(Boolean);
  const letras = partes.length >= 2 ? `${partes[0]![0]}${partes[1]![0]}` : base.slice(0, 2);
  return letras.toUpperCase();
}
