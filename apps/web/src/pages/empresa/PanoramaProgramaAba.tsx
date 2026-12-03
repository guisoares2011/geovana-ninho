import { useState, type FormEvent } from 'react';
import { IndicadorExternoCriar, type PanoramaPrograma, type Programa, type SerieMetrica } from '@ninho/shared';
import { useConsulta, useMutacao } from '../../lib/consultas.ts';
import { useErros } from '../../lib/formularios.ts';
import { diaSimples, numero, percentual } from '../../lib/formato.ts';
import { CaixaErro, Campo, Carregando, Cartao } from '../../components/ui/Basicos.tsx';
import { Seletor } from '../../components/ui/Seletor.tsx';
import { BotaoPedidoRelatorio } from '../../components/BotaoPedidoRelatorio.tsx';
import { AntesDepoisLista, BarrasAdesao } from '../../components/charts/Graficos.tsx';
import { GraficoSerie } from '../../components/charts/GraficosRecharts.tsx';
import { ListaFalas, MatrizEncontros, NotaEfeito, PraticasAoLongo, TextoEfeito } from '../../components/charts/Panoramas.tsx';

/** Panorama do programa (spec 06 e 08): o programa funcionou? O detalhe de cada ação fica na página da ação. */
export function PanoramaProgramaAba({ programa }: { programa: Programa }) {
  const consulta = useConsulta('resultadosPrograma', { params: { id: programa.id } });

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError) return <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />;
  const r = consulta.data;
  const minimo = r.programa.minimoRespostas;

  return (
    <>
      <div className="linha" style={{ justifyContent: 'flex-end' }}>
        <BotaoPedidoRelatorio programaId={programa.id} />
      </div>

      <div className="grade grade--numeros">
        <div className="cartao">
          <p className="rotulo-numero">Ações realizadas</p>
          <p className="numero">
            {r.numeros.acoes.realizadas} de {r.numeros.acoes.total}
          </p>
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Adesão</p>
          <p className="numero">{percentual(r.numeros.adesao)}</p>
          <span className="selo-n">
            {r.numeros.respostas} respostas · {r.numeros.lugares} lugares
          </span>
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Efeito médio por encontro</p>
          <EfeitoPrincipal r={r} />
        </div>
      </div>

      <Cartao titulo="Diagnóstico e fechamento">
        <DiagnosticoFechamento r={r} minimo={minimo} />
      </Cartao>

      <EfeitoDeCadaEncontro r={r} minimo={minimo} />

      <Cartao titulo="Encontros × métricas">
        <p className="apoio" style={{ fontSize: 13 }}>
          Variação do pré para o pós em cada encontro com as duas coletas fechadas. Clique no encontro para ver o detalhe.
        </p>
        <MatrizEncontros encontros={r.encontros} metricas={r.efeitoMedio} />
      </Cartao>

      <Cartao titulo="Práticas ao longo do programa">
        <PraticasAoLongo praticas={r.praticas} minimo={minimo} />
      </Cartao>

      <Cartao titulo="Adesão por coleta">
        <BarrasAdesao itens={r.adesao} />
      </Cartao>

      <Cartao titulo="O que o time disse no programa">
        <ListaFalas blocos={r.falas} minimo={minimo} comAcao />
      </Cartao>

      <Indicadores programaId={programa.id} />
    </>
  );
}

function EfeitoPrincipal({ r }: { r: PanoramaPrograma }) {
  const efeito = r.efeitoMedio.find((e) => e.metrica.chave === r.metricaPrincipal) ?? r.efeitoMedio[0];
  if (!efeito) return <p className="apoio">Aparece quando um encontro tiver pré e pós fechados.</p>;
  return (
    <>
      <p className="numero" style={{ fontSize: 28 }}>
        <TextoEfeito efeito={efeito} />
      </p>
      <span className="selo-n">{efeito.metrica.nome}</span>
    </>
  );
}

function DiagnosticoFechamento({ r, minimo }: { r: PanoramaPrograma; minimo: number }) {
  const { estado, itens } = r.diagnosticoFechamento;
  if (estado === 'sem_diagnostico') return <p className="vazio">Este programa não tem coleta de diagnóstico.</p>;
  if (estado === 'sem_fechamento') return <p className="vazio">Aparece quando o programa tiver coleta de fechamento.</p>;
  if (estado === 'aguardando') {
    return <p className="aviso aviso--neutro">Aparece quando o diagnóstico e o fechamento estiverem fechados.</p>;
  }
  return <AntesDepoisLista itens={itens} minimo={minimo} rotulos={{ antes: 'Diagnóstico', depois: 'Fechamento' }} />;
}

function EfeitoDeCadaEncontro({ r, minimo }: { r: PanoramaPrograma; minimo: number }) {
  const metricas = r.efeitoMedio.map((e) => e.metrica);
  const inicial = metricas.find((m) => m.chave === r.metricaPrincipal)?.chave ?? metricas[0]?.chave ?? '';
  const [escolha, setEscolha] = useState(inicial);
  const chave = metricas.some((m) => m.chave === escolha) ? escolha : inicial;
  const metrica = metricas.find((m) => m.chave === chave);
  const aguardando = r.encontros.filter((e) => !e.liberado);

  // Reorganiza o que veio do banco para o gráfico de linhas; nenhum valor é recalculado.
  const serie: SerieMetrica | null = metrica
    ? {
        metrica,
        pontos: r.encontros
          .filter((e) => e.liberado)
          .flatMap((e) => {
            const item = e.metricas.find((i) => i.metrica.chave === chave);
            return item ? [{ acao: { id: e.acao.id, nome: e.acao.nome }, inicio: e.acao.inicio, pre: item.antes, pos: item.depois }] : [];
          }),
      }
    : null;

  return (
    <Cartao
      titulo="Efeito de cada encontro"
      acoes={
        metricas.length > 1 ? (
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <span className="campo__rotulo">Métrica</span>
            <Seletor
              style={{ width: 'auto', minWidth: 220 }}
              valor={chave}
              aoMudar={setEscolha}
              opcoes={metricas.map((m) => ({ valor: m.chave, rotulo: m.nome }))}
            />
          </label>
        ) : undefined
      }
    >
      {serie && serie.pontos.length > 0 ? (
        <>
          <GraficoSerie serie={serie} />
          <p style={{ fontSize: 14 }}>
            Efeito médio por encontro: <TextoEfeito efeito={r.efeitoMedio.find((e) => e.metrica.chave === chave)} />
          </p>
          <NotaEfeito efeito={r.efeitoMedio.find((e) => e.metrica.chave === chave)} minimo={minimo} />
        </>
      ) : (
        <p className="vazio">Aparece quando um encontro tiver pré e pós fechados.</p>
      )}
      {aguardando.length > 0 && (
        <p className="apoio" style={{ fontSize: 13 }}>
          Aguardando fechar o pré ou o pós: {aguardando.map((e) => e.acao.nome).join(', ')}.
        </p>
      )}
    </Cartao>
  );
}

function Indicadores({ programaId }: { programaId: string }) {
  const consulta = useConsulta('listarIndicadores', { params: { id: programaId } });
  const criar = useMutacao('criarIndicador');
  const erros = useErros();
  const [f, setF] = useState({ nome: '', valor: '', dataRef: '', fonte: '' });
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const dados = erros.validar(IndicadorExternoCriar, {
      nome: f.nome,
      valor: f.valor === '' ? undefined : Number(f.valor.replace(',', '.')),
      dataRef: f.dataRef,
      fonte: f.fonte.trim() || null,
    });
    if (!dados) return;
    criar.mutate(
      { params: { id: programaId }, corpo: dados },
      { onSuccess: () => setF({ nome: '', valor: '', dataRef: '', fonte: '' }), onError: erros.deErro },
    );
  }

  return (
    <Cartao titulo="Indicadores informados pela empresa">
      {consulta.isError && <CaixaErro erro={consulta.error} />}
      {consulta.data && consulta.data.length > 0 && (
        <ul className="lista-simples">
          {consulta.data.map((i) => (
            <li key={i.id}>
              <span>
                <strong>{i.nome}</strong>
                <br />
                <span className="apoio" style={{ fontSize: 13 }}>
                  {diaSimples(i.dataRef)}
                  {i.fonte ? ` · ${i.fonte}` : ''}
                </span>
              </span>
              <span className="numero" style={{ fontSize: 22 }}>
                {numero(i.valor, 2)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={enviar} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="form-grade">
          <Campo rotulo="Indicador" erro={erros.erro('nome')}>
            {(p) => <input {...p} className="entrada" value={f.nome} onChange={mudar('nome')} />}
          </Campo>
          <Campo rotulo="Valor" erro={erros.erro('valor')}>
            {(p) => <input {...p} className="entrada" inputMode="decimal" value={f.valor} onChange={mudar('valor')} />}
          </Campo>
          <Campo rotulo="Data de referência" erro={erros.erro('dataRef')}>
            {(p) => <input {...p} className="entrada" type="date" value={f.dataRef} onChange={mudar('dataRef')} />}
          </Campo>
          <Campo rotulo="Fonte" erro={erros.erro('fonte')}>
            {(p) => <input {...p} className="entrada" value={f.fonte} onChange={mudar('fonte')} />}
          </Campo>
        </div>
        {erros.geral && (
          <p className="aviso aviso--atencao" role="alert">
            {erros.geral}
          </p>
        )}
        <div className="acoes-form">
          <button type="submit" className="botao botao--secundario" disabled={criar.isPending}>
            Registrar indicador
          </button>
        </div>
      </form>
    </Cartao>
  );
}
