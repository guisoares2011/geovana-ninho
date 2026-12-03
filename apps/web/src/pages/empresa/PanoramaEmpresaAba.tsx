import { useState } from 'react';
import { keepPreviousData } from '@tanstack/react-query';
import type { ColetaEmpresaRef, EmpresaDetalhe, PanoramaEmpresa, ProgramaLadoALado } from '@ninho/shared';
import { useConsulta } from '../../lib/consultas.ts';
import { ROTULO_MOMENTO, ROTULO_STATUS_PROGRAMA, diaCurto, diaSimples, numero, percentual } from '../../lib/formato.ts';
import { CaixaErro, Carregando, Cartao } from '../../components/ui/Basicos.tsx';
import { Seletor } from '../../components/ui/Seletor.tsx';
import { AntesDepoisLista, corVariacao } from '../../components/charts/Graficos.tsx';
import { GraficoComoOTimeChega } from '../../components/charts/GraficosRecharts.tsx';
import { TextoEfeito } from '../../components/charts/Panoramas.tsx';

/**
 * Panorama da empresa (spec 06 e 08): a empresa está melhorando? Todos os programas, numa métrica.
 * Leitura do time, nunca das pessoas: entre programas não há pareamento.
 */
export function PanoramaEmpresaAba({
  empresa,
  aoEscolherPrograma,
}: {
  empresa: EmpresaDetalhe;
  aoEscolherPrograma: (id: string) => void;
}) {
  const [metrica, setMetrica] = useState<string | undefined>(undefined);
  const consulta = useConsulta(
    'resultadosEmpresa',
    { params: { id: empresa.id }, query: metrica ? { metrica } : {} },
    { placeholderData: keepPreviousData },
  );
  const metricas = useConsulta('listarMetricas', { query: { limite: 200 } });
  const ativo = empresa.programas.find((p) => p.status === 'ativo');

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError) return <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />;
  const r = consulta.data;
  const numericas = (metricas.data?.itens ?? []).filter((m) => m.tipoEscala !== 'categoria');

  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between' }}>
        <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <span className="campo__rotulo">Métrica</span>
          <Seletor
            style={{ width: 'auto', minWidth: 260 }}
            valor={r.metrica.chave}
            aoMudar={setMetrica}
            opcoes={
              numericas.length === 0
                ? [{ valor: r.metrica.chave, rotulo: r.metrica.nome }]
                : numericas.map((m) => ({
                    valor: m.chave,
                    rotulo: m.chave === r.metricaPrincipal ? `${m.nome} (principal)` : m.nome,
                  }))
            }
          />
        </label>
        {ativo && (
          <button type="button" className="botao" onClick={() => aoEscolherPrograma(ativo.id)}>
            Ver o programa ativo: {ativo.nome}
          </button>
        )}
      </div>

      <div className="grade grade--numeros">
        <div className="cartao">
          <p className="rotulo-numero">Programas</p>
          <p className="numero">{r.numeros.programas.total}</p>
          <span className="selo-n">
            {r.numeros.programas.encerrados} {r.numeros.programas.encerrados === 1 ? 'encerrado' : 'encerrados'} · {r.numeros.programas.ativos}{' '}
            {r.numeros.programas.ativos === 1 ? 'ativo' : 'ativos'}
          </span>
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Ações realizadas</p>
          <p className="numero">
            {r.numeros.acoes.realizadas} de {r.numeros.acoes.total}
          </p>
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Respostas</p>
          <p className="numero">{r.numeros.respostas}</p>
          <span className="selo-n">em {r.numeros.coletas} coletas</span>
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Adesão média</p>
          <p className="numero">{percentual(r.numeros.adesao)}</p>
          <span className="selo-n">respostas ÷ lugares</span>
        </div>
      </div>

      <Cartao titulo="Como o time chega">
        <p className="apoio" style={{ fontSize: 13 }}>
          Média de {r.metrica.nome.toLowerCase()} em cada coleta fechada. Diagnóstico, pulso e fechamento mostram a linha de base; o pré mostra como o
          time chega a cada encontro.
        </p>
        <GraficoComoOTimeChega pontos={r.comoOTimeChega} metrica={r.metrica} />
      </Cartao>

      <Cartao titulo="Primeiro diagnóstico e leitura mais recente">
        <Comparacao r={r} />
      </Cartao>

      <Cartao titulo="Programas lado a lado">
        <p className="apoio" style={{ fontSize: 13 }}>
          {r.metrica.nome}. Efeito médio por encontro: média das variações do pré para o pós, cada encontro com o mesmo peso.
        </p>
        <ProgramasLadoALado programas={r.programas} aoEscolher={aoEscolherPrograma} />
      </Cartao>

      {r.indicadoresExternos.length > 0 && (
        <Cartao titulo="Indicadores informados pela empresa">
          <ul className="lista-simples">
            {r.indicadoresExternos.map((i, idx) => (
              <li key={`${i.programa.id}-${i.nome}-${i.dataRef}-${idx}`}>
                <span>
                  <strong>{i.nome}</strong>
                  <br />
                  <span className="apoio" style={{ fontSize: 13 }}>
                    {diaSimples(i.dataRef)} · {i.programa.nome}
                    {i.fonte ? ` · ${i.fonte}` : ''}
                  </span>
                </span>
                <span className="numero" style={{ fontSize: 22 }}>
                  {numero(i.valor, 2)}
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </>
  );
}

const rotuloColeta = (c: ColetaEmpresaRef) => `${ROTULO_MOMENTO[c.momento]} ${diaCurto(c.data)}`;

function Comparacao({ r }: { r: PanoramaEmpresa }) {
  if (!r.comparacao) {
    return <p className="vazio">Aparece quando houver um diagnóstico fechado e outra leitura de linha de base depois dele.</p>;
  }
  const { antes, depois, itens } = r.comparacao;
  return (
    <>
      <p className="apoio" style={{ fontSize: 13 }}>
        {antes.programa.nome} ({rotuloColeta(antes)}) contra {depois.programa.nome} ({rotuloColeta(depois)}). Comparação do time, não das pessoas: quem
        respondeu pode ter mudado.
      </p>
      <AntesDepoisLista itens={itens} rotulos={{ antes: rotuloColeta(antes), depois: rotuloColeta(depois) }} />
    </>
  );
}

function TextoDiagnosticoFechamento({ p }: { p: ProgramaLadoALado }) {
  const { estado, item } = p.diagnosticoFechamento;
  if (estado === 'sem_diagnostico') return <span className="apoio">sem diagnóstico</span>;
  if (estado === 'sem_fechamento') return <span className="apoio">sem fechamento</span>;
  if (estado === 'aguardando') return <span className="apoio">aguardando fechamento</span>;
  if (!item) return <span className="apoio">métrica não medida</span>;
  if (item.variacao === null) return <span className="apoio">protegido</span>;
  return (
    <span>
      <strong style={{ color: corVariacao(item.melhora, item.variacao) }}>{percentual(item.variacao, true)}</strong>{' '}
      <span className="apoio" style={{ fontSize: 13 }}>
        {item.pareado ? `pareado, ${item.pareado.pares} pares` : 'não pareado'}
      </span>
    </span>
  );
}

function ProgramasLadoALado({ programas, aoEscolher }: { programas: ProgramaLadoALado[]; aoEscolher: (id: string) => void }) {
  if (programas.length === 0) return <p className="vazio">Nenhum programa ativo ou encerrado ainda.</p>;
  return (
    <div className="tabela-cartao">
      <table className="tabela tabela--compacta">
        <thead>
          <tr>
            <th scope="col">Programa</th>
            <th scope="col">Período</th>
            <th scope="col">Ações</th>
            <th scope="col">Adesão</th>
            <th scope="col">Efeito por encontro</th>
            <th scope="col">Diagnóstico → fechamento</th>
          </tr>
        </thead>
        <tbody>
          {programas.map((p) => (
            <tr key={p.id}>
              <td>
                <button type="button" className="botao botao--texto" style={{ padding: 0 }} onClick={() => aoEscolher(p.id)}>
                  {p.nome}
                </button>
                <br />
                <span className="apoio" style={{ fontSize: 13 }}>
                  {ROTULO_STATUS_PROGRAMA[p.status].toLowerCase()}
                </span>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {diaSimples(p.inicio)} a {diaSimples(p.fim)}
              </td>
              <td>
                {p.numeros.acoes.realizadas} de {p.numeros.acoes.total}
              </td>
              <td>{percentual(p.numeros.adesao)}</td>
              <td>
                <TextoEfeito efeito={p.efeitoMedio} />
              </td>
              <td>
                <TextoDiagnosticoFechamento p={p} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
