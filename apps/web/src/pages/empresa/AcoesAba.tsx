import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Programa } from '@ninho/shared';
import { useConsulta } from '../../lib/consultas.ts';
import { ROTULO_FORMATO, ROTULO_TIPO_ACAO, dataHora } from '../../lib/formato.ts';
import { CaixaErro, Carregando, SeloStatus } from '../../components/ui/Basicos.tsx';
import { DialogoAcao } from '../../components/dialogos/DialogoAcao.tsx';
import { IconeMais } from '../../components/ui/Icones.tsx';

export function AcoesAba({ programa }: { programa: Programa }) {
  const [criando, setCriando] = useState(false);
  const consulta = useConsulta('listarAcoes', { query: { programaId: programa.id, limite: 200 } });

  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between' }}>
        <h2 className="cartao__titulo">Ações do programa</h2>
        <button type="button" className="botao" onClick={() => setCriando(true)}>
          <IconeMais /> Nova ação
        </button>
      </div>
      {consulta.isPending && <Carregando />}
      {consulta.isError && <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <div className="tabela-cartao">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Ação</th>
                <th scope="col">Formato</th>
                <th scope="col">Coletas</th>
                <th scope="col">Respostas</th>
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.length === 0 && (
                <tr>
                  <td colSpan={5} className="vazio">
                    Nenhuma ação neste programa.
                  </td>
                </tr>
              )}
              {consulta.data.itens.map((a) => (
                <tr key={a.id}>
                  <td>{dataHora(a.inicio)}</td>
                  <td>
                    <Link to={`/acoes/${a.id}`}>{a.nome}</Link>
                    <br />
                    <span className="apoio" style={{ fontSize: 13 }}>
                      {ROTULO_TIPO_ACAO[a.tipo]}
                    </span>
                  </td>
                  <td>{ROTULO_FORMATO[a.formato]}</td>
                  <td>
                    {a.coletasResumo ? (
                      <span className="linha" style={{ gap: 8 }}>
                        {a.coletasResumo.texto} <SeloStatus status={a.coletasResumo.status} />
                      </span>
                    ) : (
                      <span className="apoio">Sem coleta</span>
                    )}
                  </td>
                  <td>
                    {a.respostas} <span className="apoio">/ {a.lugares}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {criando && <DialogoAcao programaId={programa.id} aoFechar={() => setCriando(false)} />}
    </>
  );
}
