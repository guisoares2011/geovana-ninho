/**
 * Blocos dos panoramas e da coleta fechada. Tudo chega pronto das funções SQL (spec 06): aqui só se desenha.
 * Valores com `suprimido: true` viram "protegido", nunca uma estimativa.
 */
import { Link } from 'react-router-dom';
import type { ColetaComCategorias, ColetaComFalas, EfeitoMedio, Encontro, MetricaResumo, ResultadoColeta } from '@ninho/shared';
import { ResultadoProtegido } from '../ui/Basicos.tsx';
import { ROTULO_MOMENTO, numero, percentual } from '../../lib/formato.ts';
import { BarrasCategorias, BarrasRecorte, corVariacao } from './Graficos.tsx';

/** "−30% · 3 de 4 encontros" com a cor do sentido da métrica. */
export function TextoEfeito({ efeito }: { efeito: EfeitoMedio | null | undefined }) {
  if (!efeito || efeito.total === 0) return <span className="apoio">Sem encontros fechados</span>;
  if (efeito.variacao === null) return <span className="apoio">Protegido em todos os encontros</span>;
  return (
    <span>
      <strong style={{ color: corVariacao(efeito.melhora, efeito.variacao) }}>{percentual(efeito.variacao, true)}</strong>{' '}
      <span className="apoio" style={{ fontSize: 13 }}>
        {efeito.acoes === efeito.total
          ? `${efeito.total} ${efeito.total === 1 ? 'encontro' : 'encontros'}`
          : `${efeito.acoes} de ${efeito.total} encontros`}
      </span>
    </span>
  );
}

/** Explica quando algum encontro ficou fora da média (protegido). */
export function NotaEfeito({ efeito, minimo }: { efeito: EfeitoMedio | undefined; minimo: number }) {
  if (!efeito || efeito.acoes === efeito.total) return null;
  const fora = efeito.total - efeito.acoes;
  return (
    <p className="apoio" style={{ fontSize: 13 }}>
      A média usa {efeito.acoes} de {efeito.total} encontros. {fora === 1 ? 'Um ficou' : `${fora} ficaram`} de fora por ter pré ou pós com
      menos de {minimo} respostas. Cada encontro pesa igual.
    </p>
  );
}

/** Encontros × métricas: variação pré → pós de cada encontro liberado. */
export function MatrizEncontros({ encontros, metricas }: { encontros: Encontro[]; metricas: EfeitoMedio[] }) {
  const liberados = encontros.filter((e) => e.liberado);
  if (liberados.length === 0 || metricas.length === 0) {
    return <p className="vazio">Os encontros aparecem aqui quando o pré e o pós estiverem fechados.</p>;
  }
  return (
    <div className="tabela-cartao">
      <table className="tabela tabela--compacta">
        <thead>
          <tr>
            <th scope="col">Métrica</th>
            {liberados.map((e) => (
              <th scope="col" key={e.acao.id}>
                <Link to={`/acoes/${e.acao.id}`}>{e.acao.nome}</Link>
              </th>
            ))}
            <th scope="col">Média</th>
          </tr>
        </thead>
        <tbody>
          {metricas.map((m) => (
            <tr key={m.metrica.chave}>
              <th scope="row">{m.metrica.nome}</th>
              {liberados.map((e) => {
                const item = e.metricas.find((i) => i.metrica.chave === m.metrica.chave);
                if (!item) return <td key={e.acao.id} className="apoio">—</td>;
                if (item.variacao === null) {
                  return (
                    <td key={e.acao.id}>
                      <span className="celula-protegida">protegido</span>
                    </td>
                  );
                }
                return (
                  <td key={e.acao.id} style={{ color: corVariacao(item.melhora, item.variacao), fontWeight: 600 }}>
                    {percentual(item.variacao, true)}
                  </td>
                );
              })}
              <td>
                <TextoEfeito efeito={m} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Práticas ao longo do programa: % de pessoas por opção em cada coleta fechada que perguntou. */
export function PraticasAoLongo({ praticas, minimo }: { praticas: ColetaComCategorias[]; minimo: number }) {
  if (praticas.length === 0) return <p className="vazio">Nenhuma coleta fechada pergunta sobre práticas.</p>;
  const porMetrica = new Map<string, ColetaComCategorias[]>();
  for (const p of praticas) porMetrica.set(p.metrica.chave, [...(porMetrica.get(p.metrica.chave) ?? []), p]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {[...porMetrica.values()].map((coletas) => {
        const opcoes = coletas.find((c) => !c.suprimido)?.opcoes ?? [];
        return (
          <div key={coletas[0]!.metrica.chave} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontWeight: 600 }}>{coletas[0]!.metrica.nome}</p>
            {opcoes.length === 0 ? (
              <ResultadoProtegido minimo={minimo} />
            ) : (
              <div className="tabela-cartao">
                <table className="tabela tabela--compacta">
                  <thead>
                    <tr>
                      <th scope="col">% de pessoas</th>
                      {coletas.map((c) => (
                        <th scope="col" key={c.coleta.id}>
                          {c.coleta.acao.nome}
                          <br />
                          <span style={{ textTransform: 'none', letterSpacing: 0 }}>{ROTULO_MOMENTO[c.coleta.momento]}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {opcoes.map((o) => (
                      <tr key={o.valor}>
                        <th scope="row">{o.rotulo}</th>
                        {coletas.map((c) =>
                          c.suprimido ? (
                            <td key={c.coleta.id}>
                              <span className="celula-protegida">protegido</span>
                            </td>
                          ) : (
                            <td key={c.coleta.id}>{percentual(c.opcoes.find((x) => x.valor === o.valor)?.pct ?? 0)}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Falas anônimas de uma ou mais coletas, em ordem aleatória (o banco embaralha). */
export function ListaFalas({ blocos, minimo, comAcao = false }: { blocos: ColetaComFalas[]; minimo: number; comAcao?: boolean }) {
  if (blocos.length === 0) return <p className="vazio">Nenhuma pergunta aberta nas coletas fechadas.</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {blocos.map((f) => (
        <div key={f.coleta.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="apoio" style={{ fontSize: 13 }}>
            {comAcao ? `${f.coleta.acao.nome} · ` : ''}
            {ROTULO_MOMENTO[f.coleta.momento]} · falas anônimas, em ordem aleatória
          </p>
          {f.suprimido ? (
            <ResultadoProtegido minimo={minimo} />
          ) : f.falas.length === 0 ? (
            <p className="vazio">Ninguém escreveu nesta coleta.</p>
          ) : (
            <div className="grade">
              {f.falas.map((texto, i) => (
                <blockquote key={i} className="fala" style={{ margin: 0 }}>
                  {texto}
                </blockquote>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function LinhaMetrica({ m }: { m: MetricaResumo }) {
  if (m.suprimido) {
    return (
      <tr>
        <th scope="row">{m.metrica.nome}</th>
        <td colSpan={4} className="apoio">
          protegido
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <th scope="row">{m.metrica.nome}</th>
      <td>
        <strong>{numero(m.media)}</strong>
      </td>
      <td>{numero(m.mediana)}</td>
      <td>
        {numero(m.min, 0)} · {numero(m.max, 0)}
      </td>
      <td>{m.n}</td>
    </tr>
  );
}

/** Resultado de uma coleta fechada, no cartão da coleta (página da ação). */
export function ResultadoDaColeta({ resultado, minimo }: { resultado: ResultadoColeta; minimo: number }) {
  const algumaProtegida = resultado.metricas.some((m) => m.suprimido);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {resultado.metricas.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="tabela-cartao">
            <table className="tabela tabela--compacta">
              <thead>
                <tr>
                  <th scope="col">Métrica</th>
                  <th scope="col">Média</th>
                  <th scope="col">Mediana</th>
                  <th scope="col">Mín · máx</th>
                  <th scope="col">n</th>
                </tr>
              </thead>
              <tbody>
                {resultado.metricas.map((m) => (
                  <LinhaMetrica key={m.metrica.chave} m={m} />
                ))}
              </tbody>
            </table>
          </div>
          {algumaProtegida && <ResultadoProtegido minimo={minimo} />}
        </div>
      )}
      {resultado.praticas.map((p) => (
        <div key={p.metrica.chave} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="rotulo-numero">
            {p.metrica.nome} · {p.suprimido ? 'n protegido' : `n = ${p.n}`}
          </p>
          <BarrasCategorias dados={p} minimo={minimo} />
        </div>
      ))}
      {resultado.recortes.map((rc) => (
        <div key={`${rc.pergunta.id}-${rc.metrica.chave}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="rotulo-numero">
            {rc.metrica.nome} por {rc.pergunta.texto.toLowerCase()}
          </p>
          <BarrasRecorte dados={rc} minimo={minimo} />
        </div>
      ))}
      {resultado.falas && <ListaFalas blocos={[resultado.falas]} minimo={minimo} />}
    </div>
  );
}
