import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth.tsx';
import { useConsulta } from '../lib/consultas.ts';
import { ROTULO_MOMENTO, ROTULO_TIPO_ACAO, dataHora, mesAno, numero, percentual } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Carregando, Cartao, ResultadoProtegido } from '../components/ui/Basicos.tsx';
import { CampoLink } from '../components/ui/CampoLink.tsx';
import { AntesDepoisLista, corVariacao } from '../components/charts/Graficos.tsx';
import { GraficoRespostasSemana } from '../components/charts/GraficosRecharts.tsx';

export default function Inicio() {
  const { sessao } = useAuth();
  const consulta = useConsulta('resultadosInicio');
  const nome = (sessao?.user.user_metadata as { nome?: string } | undefined)?.nome ?? 'Geovana';
  const mes = mesAno();

  return (
    <>
      <Cabecalho
        eyebrow={`Início · ${mes}`}
        titulo={`Olá, ${nome}`}
        acoes={
          <Link className="botao" to="/acoes">
            Ver ações
          </Link>
        }
      />
      {consulta.isPending && <Carregando />}
      {consulta.isError && <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <>
          <Cartao titulo="Coletas abertas" n={undefined}>
            {consulta.data.coletasAbertas.length === 0 ? (
              <p className="vazio">Nenhuma coleta aberta agora.</p>
            ) : (
              <ul className="lista-simples">
                {consulta.data.coletasAbertas.map((c) => (
                  <li key={c.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <div className="linha" style={{ justifyContent: 'space-between' }}>
                      <span>
                        <Link to={`/acoes/${c.acao.id}`}>
                          <strong>{c.acao.nome}</strong>
                        </Link>{' '}
                        · {c.empresa.nome} · {ROTULO_MOMENTO[c.momento]}
                      </span>
                      <span className="apoio" style={{ fontSize: 14 }}>
                        {c.respostas} de {c.lugares} lugares
                        {c.fechaEm ? ` · fecha ${dataHora(c.fechaEm)}` : ''}
                      </span>
                    </div>
                    <CampoLink url={c.link} />
                  </li>
                ))}
              </ul>
            )}
          </Cartao>

          <div className="grade grade--2">
            <Cartao titulo="Próximas ações">
              {consulta.data.proximasAcoes.length === 0 ? (
                <p className="vazio">Nenhuma ação marcada.</p>
              ) : (
                <ul className="lista-simples">
                  {consulta.data.proximasAcoes.map((a) => (
                    <li key={a.id}>
                      <span>
                        <Link to={`/acoes/${a.id}`}>
                          <strong>{a.nome}</strong>
                        </Link>
                        <br />
                        <span className="apoio" style={{ fontSize: 14 }}>
                          {a.empresa.nome} · {ROTULO_TIPO_ACAO[a.tipo]}
                        </span>
                      </span>
                      <span className="apoio" style={{ fontSize: 14 }}>
                        {dataHora(a.inicio)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>

            <Cartao titulo="Último resultado">
              {consulta.data.ultimoResultado ? (
                <>
                  <p className="apoio">
                    <Link to={`/acoes/${consulta.data.ultimoResultado.acao.id}`}>{consulta.data.ultimoResultado.acao.nome}</Link> ·{' '}
                    <Link to={`/empresas/${consulta.data.ultimoResultado.empresa.id}`}>{consulta.data.ultimoResultado.empresa.nome}</Link>
                  </p>
                  <AntesDepoisLista itens={consulta.data.ultimoResultado.antesDepois} rotulos={{ antes: 'Pré', depois: 'Pós' }} />
                </>
              ) : (
                <p className="vazio">Os resultados aparecem quando uma ação tiver pré e pós.</p>
              )}
            </Cartao>
          </div>

          <section aria-labelledby="panorama" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 id="panorama" className="cartao__titulo">
              Panorama geral
            </h2>
            <div className="grade">
              <Cartao titulo="Respostas por semana">
                <GraficoRespostasSemana dados={consulta.data.panorama.respostasPorSemana} />
              </Cartao>
              <Cartao titulo="Estresse antes e depois">
                <Estresse dados={consulta.data.panorama.estresse} />
              </Cartao>
              <Cartao titulo="Adesão por programa">
                {consulta.data.panorama.adesaoPorPrograma.length === 0 ? (
                  <p className="vazio">Sem coletas ainda.</p>
                ) : (
                  <ul className="lista-simples">
                    {consulta.data.panorama.adesaoPorPrograma.map((p) => (
                      <li key={p.programaId}>
                        <span>
                          {p.programa}
                          <br />
                          <span className="apoio" style={{ fontSize: 13 }}>
                            {p.empresa}
                          </span>
                        </span>
                        <strong>{percentual(p.adesao)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </Cartao>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Estresse({ dados }: { dados: import('@ninho/shared').Panorama['estresse'] }) {
  if (dados.acoes === 0) return <p className="vazio">Ainda não há ações com pré e pós de estresse.</p>;
  if (dados.antes.suprimido || dados.depois.suprimido) return <ResultadoProtegido />;
  return (
    <div className="linha" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <div>
        <p className="rotulo-numero">Antes</p>
        <p className="numero" style={{ color: '#8C8783' }}>
          {numero(dados.antes.media)}
        </p>
        <span className="selo-n">n = {dados.antes.n}</span>
      </div>
      <div>
        <p className="rotulo-numero">Depois</p>
        <p className="numero" style={{ color: '#316E36' }}>
          {numero(dados.depois.media)}
        </p>
        <span className="selo-n">n = {dados.depois.n}</span>
      </div>
      <div>
        <p className="rotulo-numero">Variação</p>
        <p className="numero" style={{ color: corVariacao(dados.melhora) }}>
          {percentual(dados.variacao, true)}
        </p>
        <span className="selo-n">{dados.acoes} ações</span>
      </div>
    </div>
  );
}
