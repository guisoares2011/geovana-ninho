import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { oauth } from '../../lib/auth.tsx';
import { AVISO_CONSENTIMENTO, ERRO_CONSENTIMENTO, PEDIDO_EXPIRADO, hostDoCliente, textosConsentimento } from './textos.ts';

type Detalhes = {
  cliente: { nome: string | null; uri: string | null };
  email: string | null;
};

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'sem-pedido' }
  | { tipo: 'expirado' }
  | { tipo: 'pedido'; detalhes: Detalhes }
  | { tipo: 'redirecionando' };

/**
 * `/oauth/consent?authorization_id=…`: o Supabase Auth manda a Geovana para cá quando o Claude
 * pede acesso ao MCP do Ninho (OAuth 2.1 com registro dinâmico de cliente, padrão do Sabiá).
 */
export default function Consentimento() {
  const [busca] = useSearchParams();
  const id = busca.get('authorization_id')?.trim() ?? '';
  const [estado, setEstado] = useState<Estado>(() => (id ? { tipo: 'carregando' } : { tipo: 'sem-pedido' }));
  const [erro, setErro] = useState<string | null>(null);
  const [decidindo, setDecidindo] = useState(false);

  useEffect(() => {
    document.title = 'Permitir acesso · Ninho';
    if (!id) return;
    let ativo = true;
    oauth
      .obterDetalhes(id)
      .then(({ data, error }) => {
        if (!ativo) return;
        if (error || !data) {
          setEstado({ tipo: 'expirado' });
          return;
        }
        // Acesso já concedido antes: o Supabase devolve o destino direto.
        if (data.redirect_url) {
          setEstado({ tipo: 'redirecionando' });
          window.location.assign(data.redirect_url);
          return;
        }
        setEstado({
          tipo: 'pedido',
          detalhes: { cliente: { nome: data.client?.name ?? null, uri: data.client?.uri ?? null }, email: data.user?.email ?? null },
        });
      })
      .catch(() => ativo && setEstado({ tipo: 'expirado' }));
    return () => {
      ativo = false;
    };
  }, [id]);

  async function decidir(decisao: 'aprovar' | 'recusar') {
    setDecidindo(true);
    setErro(null);
    try {
      const { data, error } = decisao === 'aprovar' ? await oauth.aprovar(id) : await oauth.recusar(id);
      if (error || !data?.redirect_url) {
        setErro(ERRO_CONSENTIMENTO);
        setDecidindo(false);
        return;
      }
      setEstado({ tipo: 'redirecionando' });
      window.location.assign(data.redirect_url);
    } catch {
      setErro(ERRO_CONSENTIMENTO);
      setDecidindo(false);
    }
  }

  return (
    <div className="publica" style={{ justifyContent: 'center' }}>
      <main className="publica__miolo" style={{ justifyContent: 'center', flex: 'initial' }}>
        <div className="linha" style={{ gap: 14 }}>
          <img src="/ninho-icone.svg" alt="" width={44} height={44} style={{ borderRadius: 12 }} />
          <span style={{ fontFamily: 'var(--fonte-titulo)', fontSize: 26, fontWeight: 700, color: 'var(--petroleo)' }}>Ninho</span>
        </div>
        <section className="cartao">
          <p className="eyebrow">Conectar ao Ninho</p>
          <Conteudo estado={estado} erro={erro} decidindo={decidindo} aoDecidir={(d) => void decidir(d)} />
        </section>
      </main>
    </div>
  );
}

function Conteudo({
  estado,
  erro,
  decidindo,
  aoDecidir,
}: {
  estado: Estado;
  erro: string | null;
  decidindo: boolean;
  aoDecidir: (d: 'aprovar' | 'recusar') => void;
}) {
  if (estado.tipo === 'carregando') return <p role="status">Carregando o pedido…</p>;
  if (estado.tipo === 'redirecionando') return <p role="status">Voltando ao Claude…</p>;
  if (estado.tipo === 'sem-pedido') {
    return (
      <>
        <h1 style={{ fontSize: 28 }}>Pedido não encontrado</h1>
        <p className="apoio">Esse link está incompleto. Volte ao Claude e tente conectar de novo.</p>
      </>
    );
  }
  if (estado.tipo === 'expirado') {
    return (
      <>
        <h1 style={{ fontSize: 28 }}>Pedido expirado</h1>
        <p className="apoio">{PEDIDO_EXPIRADO}</p>
      </>
    );
  }

  const { detalhes } = estado;
  const textos = textosConsentimento(detalhes.cliente.nome);
  const host = hostDoCliente(detalhes.cliente.uri);
  return (
    <>
      <h1 style={{ fontSize: 28 }}>{textos.titulo}</h1>
      {host && (
        <p className="apoio" style={{ fontSize: 14 }}>
          {host}
        </p>
      )}
      <p className="apoio">{textos.intro}</p>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {textos.itens.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p style={{ fontWeight: 600 }}>{AVISO_CONSENTIMENTO}</p>
      {detalhes.email && (
        <p className="apoio" style={{ fontSize: 14 }}>
          Conta: {detalhes.email}
        </p>
      )}
      {erro && (
        <p className="aviso aviso--atencao" role="alert">
          {erro}
        </p>
      )}
      <div className="linha">
        <button type="button" className="botao" style={{ flex: 1 }} disabled={decidindo} onClick={() => aoDecidir('aprovar')}>
          Permitir
        </button>
        <button type="button" className="botao botao--secundario" style={{ flex: 1 }} disabled={decidindo} onClick={() => aoDecidir('recusar')}>
          Recusar
        </button>
      </div>
    </>
  );
}
