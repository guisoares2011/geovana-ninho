import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErroApi } from '../lib/api.ts';
import { ProvedorAuth, useAuth } from '../lib/auth.tsx';
import { Carregando } from '../components/ui/Basicos.tsx';
import { Layout } from './Layout.tsx';
import Login from '../pages/Login.tsx';
import Inicio from '../pages/Inicio.tsx';
import Empresas from '../pages/Empresas.tsx';
import Empresa from '../pages/Empresa.tsx';
import Acoes from '../pages/Acoes.tsx';
import AcaoPagina from '../pages/Acao.tsx';
import Formularios from '../pages/Formularios.tsx';
import Construtor from '../pages/Construtor.tsx';
import Metricas from '../pages/Metricas.tsx';
import Configuracoes from '../pages/Configuracoes.tsx';
import NaoEncontrada from '../pages/NaoEncontrada.tsx';
import Consentimento from '../pages/oauth/Consentimento.tsx';

function criarCliente() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (tentativas, erro) => {
          if (erro instanceof ErroApi && erro.status >= 400 && erro.status < 500) return false;
          return tentativas < 2;
        },
      },
    },
  });
}

/** Exige sessão; sem ela, manda para o login com `next` de volta para cá. */
function ExigeSessao({ children }: { children: ReactNode }) {
  const { carregando, sessao } = useAuth();
  const local = useLocation();
  if (carregando) return <Carregando />;
  if (!sessao) return <Navigate to={`/entrar?next=${encodeURIComponent(local.pathname + local.search)}`} replace />;
  return <>{children}</>;
}

function Protegida() {
  return (
    <ExigeSessao>
      <Layout>
        <Routes>
          <Route index element={<Inicio />} />
          <Route path="empresas" element={<Empresas />} />
          <Route path="empresas/:id" element={<Empresa aba="resultados" />} />
          <Route path="empresas/:id/acoes" element={<Empresa aba="acoes" />} />
          <Route path="acoes" element={<Acoes />} />
          <Route path="acoes/:id" element={<AcaoPagina />} />
          <Route path="formularios" element={<Formularios />} />
          <Route path="formularios/:id" element={<Construtor />} />
          <Route path="metricas" element={<Metricas />} />
          <Route path="configuracoes" element={<Configuracoes />} />
          <Route path="*" element={<NaoEncontrada />} />
        </Routes>
      </Layout>
    </ExigeSessao>
  );
}

export default function Painel() {
  const [cliente] = useState(criarCliente);
  return (
    <QueryClientProvider client={cliente}>
      <ProvedorAuth>
        <Routes>
          <Route path="entrar" element={<Login />} />
          <Route
            path="oauth/consent"
            element={
              <ExigeSessao>
                <Consentimento />
              </ExigeSessao>
            }
          />
          <Route path="*" element={<Protegida />} />
        </Routes>
      </ProvedorAuth>
    </QueryClientProvider>
  );
}
