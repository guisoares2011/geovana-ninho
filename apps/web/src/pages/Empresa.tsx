import { useState } from 'react';
import { NavLink, useParams, useSearchParams } from 'react-router-dom';
import type { Programa } from '@ninho/shared';
import { useConsulta } from '../lib/consultas.ts';
import { ROTULO_STATUS_PROGRAMA, diaSimples } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Carregando } from '../components/ui/Basicos.tsx';
import { Seletor } from '../components/ui/Seletor.tsx';
import { DialogoEmpresa } from '../components/dialogos/DialogoEmpresa.tsx';
import { DialogoPrograma } from '../components/dialogos/DialogoPrograma.tsx';
import { IconeMais } from '../components/ui/Icones.tsx';
import { PanoramaEmpresaAba } from './empresa/PanoramaEmpresaAba.tsx';
import { PanoramaProgramaAba } from './empresa/PanoramaProgramaAba.tsx';
import { AcoesAba } from './empresa/AcoesAba.tsx';

/** Valor do seletor para "Todos os programas" (panorama da empresa). */
export const TODOS = 'todos';

/** Programa padrão da aba Ações: o ativo mais recente; senão o mais recente de todos. */
function programaPadrao(programas: Programa[]): Programa | undefined {
  const ordenados = [...programas].sort((a, b) => (b.inicio ?? b.createdAt).localeCompare(a.inicio ?? a.createdAt));
  return ordenados.find((p) => p.status === 'ativo') ?? ordenados[0];
}

export function AbasEmpresa({ empresaId, busca }: { empresaId: string; busca: string }) {
  return (
    <nav className="abas" aria-label="Seções da empresa">
      <NavLink end className="abas__item" to={{ pathname: `/empresas/${empresaId}`, search: busca }}>
        Resultados
      </NavLink>
      <NavLink end className="abas__item" to={{ pathname: `/empresas/${empresaId}/acoes`, search: busca }}>
        Ações
      </NavLink>
    </nav>
  );
}

export default function Empresa({ aba }: { aba: 'resultados' | 'acoes' }) {
  const { id = '' } = useParams();
  const [busca, setBusca] = useSearchParams();
  const consulta = useConsulta('obterEmpresa', { params: { id } });
  const [dialogo, setDialogo] = useState<'empresa' | 'novoPrograma' | 'editarPrograma' | null>(null);

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError) return <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />;

  const empresa = consulta.data;
  // Resultados abre em "Todos os programas" (decisão de 21/11/2026). Ações sempre mostra um programa.
  const programaId = busca.get('programa');
  const escolhido = empresa.programas.find((p) => p.id === programaId);
  const todos = aba === 'resultados' && !escolhido;
  const programa = escolhido ?? (aba === 'acoes' ? programaPadrao(empresa.programas) : undefined);

  function escolherPrograma(novo: string) {
    const b = new URLSearchParams(busca);
    if (novo === TODOS) b.delete('programa');
    else b.set('programa', novo);
    setBusca(b, { replace: true });
  }

  const textoBusca = escolhido ? `?programa=${escolhido.id}` : '';
  const opcoesPrograma = [
    ...(aba === 'resultados' ? [{ valor: TODOS, rotulo: 'Todos os programas' }] : []),
    ...empresa.programas.map((p) => ({ valor: p.id, rotulo: `${p.nome} (${ROTULO_STATUS_PROGRAMA[p.status].toLowerCase()})` })),
  ];

  return (
    <>
      <Cabecalho
        eyebrow={[empresa.segmento, empresa.cidade, empresa.tamanhoTime ? `${empresa.tamanhoTime} pessoas` : null]
          .filter(Boolean)
          .join(' · ') || 'Empresa interagente'}
        titulo={empresa.nome}
        acoes={
          <>
            <button type="button" className="botao botao--secundario" onClick={() => setDialogo('empresa')}>
              Editar empresa
            </button>
            <button type="button" className="botao" onClick={() => setDialogo('novoPrograma')}>
              <IconeMais /> Novo programa
            </button>
          </>
        }
      />

      <div className="linha" style={{ justifyContent: 'space-between' }}>
        <AbasEmpresa empresaId={empresa.id} busca={textoBusca} />
        {empresa.programas.length > 0 && (programa || todos) && (
          <div className="linha">
            <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <span className="campo__rotulo">Programa</span>
              <Seletor
                style={{ width: 'auto', minWidth: 220 }}
                valor={programa?.id ?? TODOS}
                aoMudar={escolherPrograma}
                opcoes={opcoesPrograma}
              />
            </label>
            {programa && (
              <button type="button" className="botao botao--texto" onClick={() => setDialogo('editarPrograma')}>
                Editar programa
              </button>
            )}
          </div>
        )}
      </div>

      {empresa.programas.length > 0 && todos ? (
        <PanoramaEmpresaAba empresa={empresa} aoEscolherPrograma={escolherPrograma} />
      ) : programa ? (
        <>
          <p className="apoio" style={{ fontSize: 14 }}>
            {programa.objetivo ? `${programa.objetivo} · ` : ''}
            {diaSimples(programa.inicio)} a {diaSimples(programa.fim)} · mínimo de {programa.minimoRespostas} respostas por resultado
          </p>
          {aba === 'resultados' ? (
            <PanoramaProgramaAba key={programa.id} programa={programa} />
          ) : (
            <AcoesAba key={programa.id} programa={programa} />
          )}
        </>
      ) : (
        <div className="cartao">
          <p>Esta empresa ainda não tem programa. Crie o primeiro para cadastrar ações e coletas.</p>
          <div>
            <button type="button" className="botao" onClick={() => setDialogo('novoPrograma')}>
              Criar programa
            </button>
          </div>
        </div>
      )}

      {dialogo === 'empresa' && <DialogoEmpresa empresa={empresa} aoFechar={() => setDialogo(null)} />}
      {dialogo === 'novoPrograma' && (
        <DialogoPrograma empresaId={empresa.id} aoFechar={() => setDialogo(null)} aoCriar={(p) => escolherPrograma(p.id)} />
      )}
      {dialogo === 'editarPrograma' && programa && (
        <DialogoPrograma empresaId={empresa.id} programa={programa} aoFechar={() => setDialogo(null)} />
      )}
    </>
  );
}
