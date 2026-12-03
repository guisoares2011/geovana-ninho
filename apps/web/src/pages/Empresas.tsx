import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useConsulta } from '../lib/consultas.ts';
import { ROTULO_STATUS_PROGRAMA, dataHora, percentual } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Carregando } from '../components/ui/Basicos.tsx';
import { DialogoEmpresa } from '../components/dialogos/DialogoEmpresa.tsx';
import { IconeMais } from '../components/ui/Icones.tsx';

export default function Empresas() {
  const [busca, setBusca] = useState('');
  const [cursor, setCursor] = useState<string | undefined>();
  const [criando, setCriando] = useState(false);
  const consulta = useConsulta('listarEmpresas', { query: { busca: busca.trim() || undefined, cursor } });

  return (
    <>
      <Cabecalho
        eyebrow="Empresas interagentes"
        titulo="Empresas"
        acoes={
          <button type="button" className="botao" onClick={() => setCriando(true)}>
            <IconeMais /> Nova empresa
          </button>
        }
      />
      <div className="filtros">
        <label className="campo">
          <span className="campo__rotulo">Buscar</span>
          <input
            className="entrada"
            type="search"
            value={busca}
            placeholder="Nome da empresa"
            onChange={(e) => {
              setBusca(e.target.value);
              setCursor(undefined);
            }}
          />
        </label>
      </div>
      {consulta.isPending && <Carregando />}
      {consulta.isError && <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <div className="tabela-cartao">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Empresa</th>
                <th scope="col">Programa</th>
                <th scope="col">Ações</th>
                <th scope="col">Próxima ação</th>
                <th scope="col">Adesão</th>
                <th scope="col">Estresse</th>
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.length === 0 && (
                <tr>
                  <td colSpan={6} className="vazio">
                    Nenhuma empresa interagente cadastrada.
                  </td>
                </tr>
              )}
              {consulta.data.itens.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link to={`/empresas/${e.id}`}>{e.nome}</Link>
                    <br />
                    <span className="apoio" style={{ fontSize: 13 }}>
                      {[e.segmento, e.tamanhoTime ? `${e.tamanhoTime} pessoas` : null].filter(Boolean).join(' · ')}
                    </span>
                  </td>
                  <td>
                    {e.programaAtual ? (
                      <>
                        {e.programaAtual.nome}
                        <br />
                        <span className="selo">{ROTULO_STATUS_PROGRAMA[e.programaAtual.status]}</span>
                      </>
                    ) : (
                      <span className="apoio">Sem programa</span>
                    )}
                  </td>
                  <td>
                    {e.acoes.realizadas}/{e.acoes.total}
                  </td>
                  <td>
                    {e.proximaAcao ? (
                      <>
                        {e.proximaAcao.nome}
                        <br />
                        <span className="apoio" style={{ fontSize: 13 }}>
                          {dataHora(e.proximaAcao.inicio)}
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{percentual(e.adesao)}</td>
                  <td>
                    {e.estresseVariacao === 'suprimido' ? (
                      <span className="selo selo--livre" title="Menos de 5 respostas: resultado protegido">
                        Protegido
                      </span>
                    ) : (
                      percentual(e.estresseVariacao, true)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(cursor || consulta.data?.proximoCursor) && (
        <div className="linha">
          {cursor && (
            <button type="button" className="botao botao--secundario" onClick={() => setCursor(undefined)}>
              Voltar ao início da lista
            </button>
          )}
          {consulta.data?.proximoCursor && (
            <button type="button" className="botao botao--secundario" onClick={() => setCursor(consulta.data.proximoCursor ?? undefined)}>
              Mais empresas
            </button>
          )}
        </div>
      )}
      {criando && <DialogoEmpresa aoFechar={() => setCriando(false)} />}
    </>
  );
}
