import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { iniciais, useAuth } from '../lib/auth.tsx';
import {
  IconeAcoes,
  IconeConfiguracoes,
  IconeEmpresas,
  IconeFormularios,
  IconeInicio,
  IconeMenu,
  IconeMetricas,
  IconeRecolher,
  IconeSair,
} from '../components/ui/Icones.tsx';

const TITULOS: [RegExp, string][] = [
  [/^\/empresas/, 'Empresas'],
  [/^\/acoes/, 'Ações'],
  [/^\/formularios/, 'Formulários'],
  [/^\/metricas/, 'Métricas'],
  [/^\/configuracoes/, 'Configurações'],
  [/^\/$/, 'Início'],
];

function lerRecolhido(): boolean {
  try {
    return localStorage.getItem('ninho:menu-recolhido') === '1';
  } catch {
    return false;
  }
}

function ItemMenu({ para, icone, rotulo, fim }: { para: string; icone: ReactNode; rotulo: string; fim?: boolean }) {
  return (
    <NavLink to={para} end={fim} className="menu__item" title={rotulo}>
      {icone}
      <span className="menu__rotulo">{rotulo}</span>
    </NavLink>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { sessao, sair } = useAuth();
  const local = useLocation();
  const [recolhido, setRecolhido] = useState(lerRecolhido);
  const [menuAberto, setMenuAberto] = useState(false);
  const titulo = TITULOS.find(([re]) => re.test(local.pathname))?.[1] ?? 'Ninho';

  useEffect(() => {
    setMenuAberto(false);
  }, [local.pathname]);

  useEffect(() => {
    document.title = `${titulo} · Ninho`;
  }, [titulo]);

  function alternarRecolhido() {
    setRecolhido((r) => {
      try {
        localStorage.setItem('ninho:menu-recolhido', r ? '0' : '1');
      } catch {
        // sem armazenamento local: só não lembra a preferência
      }
      return !r;
    });
  }

  const email = sessao?.user.email;
  const nome = (sessao?.user.user_metadata as { nome?: string } | undefined)?.nome;

  return (
    <div className="layout" data-recolhido={recolhido} data-menu-aberto={menuAberto}>
      <nav className="menu" aria-label="Menu principal">
        <NavLink to="/" className="menu__marca" aria-label="Ninho, início">
          <img className="menu__icone" src="/ninho-icone.svg" alt="" width={44} height={44} />
          <span className="menu__nome">Ninho</span>
        </NavLink>
        <ItemMenu para="/" fim icone={<IconeInicio />} rotulo="Início" />
        <ItemMenu para="/empresas" icone={<IconeEmpresas />} rotulo="Empresas" />
        <ItemMenu para="/acoes" icone={<IconeAcoes />} rotulo="Ações" />
        <p className="menu__secao">Coleta</p>
        <ItemMenu para="/formularios" icone={<IconeFormularios />} rotulo="Formulários" />
        <ItemMenu para="/metricas" icone={<IconeMetricas />} rotulo="Métricas" />
        <div className="menu__rodape">
          <ItemMenu para="/configuracoes" icone={<IconeConfiguracoes />} rotulo="Configurações" />
          <button type="button" className="menu__item" onClick={alternarRecolhido} aria-pressed={recolhido} title="Recolher menu">
            <IconeRecolher />
            <span className="menu__rotulo">{recolhido ? 'Abrir menu' : 'Recolher menu'}</span>
          </button>
          <button type="button" className="menu__item" onClick={() => void sair()} title="Sair">
            <IconeSair />
            <span className="menu__rotulo">Sair</span>
          </button>
        </div>
      </nav>
      {menuAberto && (
        <button type="button" className="menu-fundo" aria-label="Fechar menu" onClick={() => setMenuAberto(false)} />
      )}
      <div className="principal">
        <header className="topo">
          <div className="linha">
            <button
              type="button"
              className="botao botao--texto topo__menu-movel"
              aria-label="Abrir menu"
              aria-expanded={menuAberto}
              onClick={() => setMenuAberto((a) => !a)}
            >
              <IconeMenu />
            </button>
            <span className="topo__titulo">{titulo}</span>
          </div>
          <span className="avatar" title={email} aria-label={`Conta: ${email ?? ''}`} role="img">
            {iniciais(email, nome)}
          </span>
        </header>
        <main className="conteudo" id="conteudo">
          {children}
        </main>
      </div>
    </div>
  );
}
