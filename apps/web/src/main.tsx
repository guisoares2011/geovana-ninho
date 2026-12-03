import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './estilos.css';

// A página pública e o painel ficam em pacotes separados: quem responde pelo celular
// não baixa Recharts, supabase-js nem as telas do painel (spec 05: carregar em menos de 2 s em 4G).
const PaginaPublica = lazy(() => import('./public/PaginaPublica.tsx'));
const Painel = lazy(() => import('./app/Painel.tsx'));

const raiz = document.getElementById('root');
if (!raiz) throw new Error('Elemento #root não encontrado');

createRoot(raiz).render(
  <StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/r/:token" element={<PaginaPublica />} />
          <Route path="/*" element={<Painel />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
