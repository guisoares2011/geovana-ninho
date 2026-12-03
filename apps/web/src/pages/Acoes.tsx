import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TipoAcao } from '@ninho/shared';
import { useConsulta } from '../lib/consultas.ts';
import { ROTULO_FORMATO, ROTULO_TIPO_ACAO, dataHora } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Carregando, SeloStatus } from '../components/ui/Basicos.tsx';
import { Seletor } from '../components/ui/Seletor.tsx';

const MOMENTOS = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'proximas', rotulo: 'Próximas' },
  { valor: 'realizadas', rotulo: 'Realizadas' },
] as const;

export default function Acoes() {
  const [busca, setBusca] = useSearchParams();
  const [cursor, setCursor] = useState<string | undefined>();
  const momento = busca.get('momento') ?? 'todas';
  const empresaId = busca.get('empresa') ?? undefined;
  const tipo = busca.get('tipo') ?? undefined;
  const empresas = useConsulta('listarEmpresas', { query: { limite: 200 } });
  const consulta = useConsulta('listarAcoes', { query: { momento, empresaId, tipo, cursor } });

  function filtrar(chave: string, valor: string | undefined) {
    const b = new URLSearchParams(busca);
    if (valor) b.set(chave, valor);
    else b.delete(chave);
    setBusca(b, { replace: true });
    setCursor(undefined);
  }

  return (
    <>
      <Cabecalho eyebrow="Encontros, vivências, palestras e oficinas" titulo="Ações" />
      <div className="filtros">
        <div className="abas" role="group" aria-label="Período">
          {MOMENTOS.map((m) => (
            <button
              key={m.valor}
              type="button"
              className="abas__item"
              style={{ border: 0, cursor: 'pointer', background: momento === m.valor ? undefined : 'none' }}
              aria-current={momento === m.valor ? 'page' : undefined}
              aria-pressed={momento === m.valor}
              onClick={() => filtrar('momento', m.valor === 'todas' ? undefined : m.valor)}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
        <label className="campo">
          <span className="campo__rotulo">Empresa</span>
          <Seletor
            valor={empresaId ?? ''}
            aoMudar={(v) => filtrar('empresa', v || undefined)}
            opcoes={[{ valor: '', rotulo: 'Todas' }, ...(empresas.data?.itens.map((e) => ({ valor: e.id, rotulo: e.nome })) ?? [])]}
          />
        </label>
        <label className="campo">
          <span className="campo__rotulo">Tipo</span>
          <Seletor
            valor={tipo ?? ''}
            aoMudar={(v) => filtrar('tipo', v || undefined)}
            opcoes={[{ valor: '', rotulo: 'Todos' }, ...TipoAcao.options.map((t) => ({ valor: t, rotulo: ROTULO_TIPO_ACAO[t] }))]}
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
                <th scope="col">Data</th>
                <th scope="col">Ação</th>
                <th scope="col">Empresa</th>
                <th scope="col">Formato</th>
                <th scope="col">Coletas</th>
                <th scope="col">Respostas</th>
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.length === 0 && (
                <tr>
                  <td colSpan={6} className="vazio">
                    Nenhuma ação com esses filtros.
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
                  <td>
                    <Link to={`/empresas/${a.empresa.id}?programa=${a.programa.id}`} style={{ fontWeight: 500 }}>
                      {a.empresa.nome}
                    </Link>
                    <br />
                    <span className="apoio" style={{ fontSize: 13 }}>
                      {a.programa.nome}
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
      {(cursor || consulta.data?.proximoCursor) && (
        <div className="linha">
          {cursor && (
            <button type="button" className="botao botao--secundario" onClick={() => setCursor(undefined)}>
              Voltar ao início da lista
            </button>
          )}
          {consulta.data?.proximoCursor && (
            <button type="button" className="botao botao--secundario" onClick={() => setCursor(consulta.data.proximoCursor ?? undefined)}>
              Mais ações
            </button>
          )}
        </div>
      )}
    </>
  );
}
