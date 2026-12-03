/** Gráficos que usam Recharts. Só são carregados nas telas do painel. */
import type { MetricaRef, Panorama, PontoTime, SerieMetrica } from '@ninho/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ROTULO_MOMENTO, diaCurto, numero } from '../../lib/formato.ts';
import { CORES } from './Graficos.tsx';

const eixo = { fontSize: 12, fill: '#5F5D5B' };

/** Linha pré e linha pós por encontro. Pontos protegidos ficam vazios e listados abaixo. */
export function GraficoSerie({ serie }: { serie: SerieMetrica }) {
  const dados = serie.pontos.map((p) => ({
    nome: p.acao.nome,
    pre: p.pre && !p.pre.suprimido ? p.pre.media : null,
    pos: p.pos && !p.pos.suprimido ? p.pos.media : null,
    nPre: p.pre?.n ?? null,
    nPos: p.pos?.n ?? null,
  }));
  const protegidos = serie.pontos.filter((p) => p.pre?.suprimido || p.pos?.suprimido).map((p) => p.acao.nome);
  if (dados.length === 0) return <p className="vazio">Ainda não há encontros com essa métrica.</p>;
  return (
    <div>
      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer>
          <LineChart data={dados} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="#ECE2DB" vertical={false} />
            <XAxis dataKey="nome" tick={eixo} tickLine={false} axisLine={{ stroke: '#ECE2DB' }} />
            <YAxis
              domain={[serie.metrica.minimo ?? 'auto', serie.metrica.maximo ?? 'auto']}
              tick={eixo}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              formatter={(valor: number, nome: string, item) => {
                const n = nome === 'Pré' ? item.payload.nPre : item.payload.nPos;
                return [`${numero(valor)} (n = ${n})`, nome];
              }}
            />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Line name="Pré" type="monotone" dataKey="pre" stroke={CORES.antes} strokeWidth={2} dot={{ r: 4 }} connectNulls={false} />
            <Line name="Pós" type="monotone" dataKey="pos" stroke={CORES.depois} strokeWidth={2.5} dot={{ r: 4 }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {protegidos.length > 0 && (
        <p className="apoio" style={{ fontSize: 13 }}>
          Resultado protegido (menos respostas que o mínimo): {protegidos.join(', ')}.
        </p>
      )}
    </div>
  );
}

/** Respostas por semana (panorama do início). */
export function GraficoRespostasSemana({ dados }: { dados: Panorama['respostasPorSemana'] }) {
  if (dados.length === 0) return <p className="vazio">Nenhuma resposta nas últimas semanas.</p>;
  const linhas = dados.map((d) => ({ semana: diaCurto(`${d.semana}T12:00:00Z`), n: d.n }));
  return (
    <div style={{ width: '100%', height: 180 }}>
      <ResponsiveContainer>
        <BarChart data={linhas} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid stroke="#ECE2DB" vertical={false} />
          <XAxis dataKey="semana" tick={eixo} tickLine={false} axisLine={{ stroke: '#ECE2DB' }} />
          <YAxis tick={eixo} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip formatter={(v: number) => [`${v} respostas`, 'Semana']} />
          <Bar dataKey="n" fill={CORES.faixa} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Marcas do eixo para escalas conhecidas (0–10 de 2 em 2, 1–5 de 1 em 1); senão, as do Recharts. */
function marcasDaEscala(m: MetricaRef): number[] | undefined {
  if (m.minimo === null || m.maximo === null) return undefined;
  const passo = m.maximo - m.minimo > 5 ? 2 : 1;
  const marcas: number[] = [];
  for (let v = m.minimo; v <= m.maximo; v += passo) marcas.push(v);
  return marcas;
}

/**
 * Como o time chega (panorama da empresa): média da métrica em cada coleta fechada, em ordem de data.
 * Linha de base (diagnóstico, pulso, fechamento, acompanhamento) ligada; pré de cada encontro em pontos.
 * Pontos protegidos ficam fora do desenho e listados abaixo.
 */
export function GraficoComoOTimeChega({ pontos, metrica }: { pontos: PontoTime[]; metrica: MetricaRef }) {
  if (pontos.length === 0) return <p className="vazio">Ainda não há coleta fechada com essa métrica.</p>;
  const dados = pontos.map((p) => {
    const media = p.valor.suprimido ? null : p.valor.media;
    return {
      rotulo: diaCurto(p.data),
      base: p.linhaDeBase ? media : null,
      pre: p.linhaDeBase ? null : media,
      detalhe: `${p.acao.nome} · ${ROTULO_MOMENTO[p.momento]} · ${p.programa.nome}`,
      n: p.valor.n,
    };
  });
  const protegidos = pontos.filter((p) => p.valor.suprimido);
  return (
    <div>
      <div style={{ width: '100%', height: 280 }}>
        <ResponsiveContainer>
          <ComposedChart data={dados} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="#ECE2DB" vertical={false} />
            <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={{ stroke: '#ECE2DB' }} />
            <YAxis
              domain={[metrica.minimo ?? 'auto', metrica.maximo ?? 'auto']}
              ticks={marcasDaEscala(metrica)}
              tick={eixo}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              formatter={(valor: number, nome: string, item) => [`${numero(valor)} (n = ${item.payload.n})`, nome]}
              labelFormatter={(_, itens) => (itens?.[0]?.payload as { detalhe?: string } | undefined)?.detalhe ?? ''}
            />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Line
              name="Diagnóstico, pulso e fechamento"
              type="linear"
              dataKey="base"
              stroke={CORES.petroleo}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={{ r: 6, fill: CORES.petroleo }}
              connectNulls
              isAnimationActive={false}
            />
            <Scatter name="Pré de cada encontro" dataKey="pre" fill={CORES.antes} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="apoio" style={{ fontSize: 13 }}>
        Escala {numero(metrica.minimo, 0)}–{numero(metrica.maximo, 0)}
        {metrica.sentido === 'menor_melhor' ? ', menor é melhor' : metrica.sentido === 'maior_melhor' ? ', maior é melhor' : ''}. Sem linha de
        tendência: com times pequenos, leia como tendência.
      </p>
      {protegidos.length > 0 && (
        <p className="apoio" style={{ fontSize: 13 }}>
          Resultado protegido (menos respostas que o mínimo):{' '}
          {protegidos.map((p) => `${p.acao.nome} · ${ROTULO_MOMENTO[p.momento]}`).join(', ')}.
        </p>
      )}
    </div>
  );
}
