import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { caminhoSeguro, useAuth } from '../lib/auth.tsx';
import { Campo, Carregando } from '../components/ui/Basicos.tsx';

export default function Login() {
  const { sessao, carregando, entrarComSenha, enviarLinkMagico } = useAuth();
  const local = useLocation();
  const [busca] = useSearchParams();
  const next = busca.get('next');
  const de = caminhoSeguro(next) ? next : ((local.state as { de?: string } | null)?.de ?? '/');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [modo, setModo] = useState<'senha' | 'link'>('senha');
  const [erro, setErro] = useState<string | null>(() =>
    busca.get('erro') === 'link' ? 'Esse link de acesso expirou ou já foi usado. Peça outro ou entre com a senha.' : null,
  );
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (carregando) return <Carregando />;
  if (sessao) return <Navigate to={caminhoSeguro(de) ? de : '/'} replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setEnviando(true);
    const falha = modo === 'senha' ? await entrarComSenha(email.trim(), senha) : await enviarLinkMagico(email.trim(), de);
    setEnviando(false);
    if (falha) setErro(falha);
    else if (modo === 'link') setAviso('Enviamos um link de acesso para o seu e-mail.');
  }

  return (
    <div className="publica" style={{ justifyContent: 'center' }}>
      <main className="publica__miolo" style={{ justifyContent: 'center', flex: 'initial' }}>
        <div className="linha" style={{ gap: 14 }}>
          <img src="/ninho-icone.svg" alt="" width={52} height={52} style={{ borderRadius: 14 }} />
          <h1 style={{ fontSize: 34 }}>Ninho</h1>
        </div>
        <form className="cartao" onSubmit={enviar} noValidate>
          <h2 className="cartao__titulo">Entrar no painel</h2>
          <Campo rotulo="E-mail">
            {(p) => (
              <input
                {...p}
                className="entrada"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Campo>
          {modo === 'senha' && (
            <Campo rotulo="Senha">
              {(p) => (
                <input
                  {...p}
                  className="entrada"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
              )}
            </Campo>
          )}
          {erro && (
            <p className="aviso aviso--atencao" role="alert">
              {erro}
            </p>
          )}
          {aviso && (
            <p className="aviso" role="status">
              {aviso}
            </p>
          )}
          <button className="botao" type="submit" disabled={enviando || !email || (modo === 'senha' && !senha)}>
            {enviando ? 'Aguarde…' : modo === 'senha' ? 'Entrar' : 'Enviar link de acesso'}
          </button>
          <button
            type="button"
            className="botao botao--texto"
            onClick={() => {
              setModo(modo === 'senha' ? 'link' : 'senha');
              setErro(null);
              setAviso(null);
            }}
          >
            {modo === 'senha' ? 'Prefiro receber um link por e-mail' : 'Entrar com senha'}
          </button>
        </form>
      </main>
    </div>
  );
}
