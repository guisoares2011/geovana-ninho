/**
 * Gráficos do painel. Tudo chega pronto das funções SQL (spec 06): aqui só se desenha.
 * Valores com `suprimido: true` viram o cartão "resultado protegido", nunca uma estimativa.
 */
import type { AdesaoItem, AntesDepois, Categorias, Recorte, Valor } from '@ninho/shared';
import { ResultadoProtegido } from '../ui/Basicos.tsx';
import { ROTULO_MOMENTO, diaCurto, numero, percentual } from '../../lib/formato.ts';

export const CORES = {
  antes: '#8C8783',
  depois: '#316E36',
  faixa: '#B9DB97',
  piora: '#A64B3C',
  petroleo: '#22495A',
};

function textoValor(v: Valor) {
  return v.suprimido ? 'protegido' : `${numero(v.media)} (n = ${v.n ?? '—'})`;
}

function posicao(valor: number, minimo: number, maximo: number) {
  if (maximo <= minimo) return 50;
  return Math.min(100, Math.max(0, ((valor - minimo) / (maximo - minimo)) * 100));
}

/** Cor da variação pelo sentido da métrica. Variação que aparece como 0% fica neutra, nem melhora nem piora. */
export function corVariacao(melhora: boolean | null, variacao?: number | null) {
  if (variacao !== undefined && variacao !== null && Math.round(variacao * 100) === 0) return CORES.petroleo;
  if (melhora === true) return CORES.depois;
  if (melhora === false) return CORES.piora;
  return CORES.petroleo;
}

/** Dois pontos ligados por métrica, com a variação em % (spec 06, "Antes e depois da ação"). */
export function AntesDepoisLista({
  itens,
  minimo = 5,
  rotulos = { antes: 'Antes', depois: 'Depois' },
}: {
  itens: AntesDepois[];
  minimo?: number;
  rotulos?: { antes: string; depois: string };
}) {
  if (itens.length === 0) return <p className="vazio">Ainda não há antes e depois para mostrar.</p>;
  return (
    <div>
      <div className="ad__legenda" aria-hidden="true">
        <span>
          <span className="ponto-legenda" style={{ background: CORES.antes }} />
          {rotulos.antes}
        </span>
        <span>
          <span className="ponto-legenda" style={{ background: CORES.depois }} />
          {rotulos.depois}
        </span>
      </div>
      {itens.map((item) => (
        <ItemAntesDepois key={item.metrica.chave} item={item} minimo={minimo} rotulos={rotulos} />
      ))}
    </div>
  );
}

function ItemAntesDepois({
  item,
  minimo,
  rotulos,
}: {
  item: AntesDepois;
  minimo: number;
  rotulos: { antes: string; depois: string };
}) {
  const { metrica, antes, depois } = item;
  const protegido = antes.suprimido || depois.suprimido;
  const min = metrica.minimo ?? 0;
  const max = metrica.maximo ?? 10;
  return (
    <div className="ad">
      <div className="ad__topo">
        <span className="ad__nome">{metrica.nome}</span>
        {!protegido && item.variacao !== null && (
          <span className="ad__variacao" style={{ color: corVariacao(item.melhora, item.variacao) }}>
            {percentual(item.variacao, true)}
          </span>
        )}
      </div>
      {protegido ? (
        <ResultadoProtegido minimo={minimo} />
      ) : (
        <>
          <div
            className="ad__trilho"
            role="img"
            aria-label={`${metrica.nome}: ${rotulos.antes.toLowerCase()} ${textoValor(antes)}, ${rotulos.depois.toLowerCase()} ${textoValor(depois)}`}
          >
            {antes.media !== null && depois.media !== null && (
              <span
                className="ad__faixa"
                style={{
                  left: `${Math.min(posicao(antes.media, min, max), posicao(depois.media, min, max))}%`,
                  width: `${Math.abs(posicao(depois.media, min, max) - posicao(antes.media, min, max))}%`,
                }}
              />
            )}
            {antes.media !== null && (
              <span className="ad__ponto" style={{ left: `${posicao(antes.media, min, max)}%`, background: CORES.antes }} />
            )}
            {depois.media !== null && (
              <span className="ad__ponto" style={{ left: `${posicao(depois.media, min, max)}%`, background: CORES.depois }} />
            )}
          </div>
          <div className="ad__legenda">
            <span>
              {rotulos.antes}: {textoValor(antes)}
            </span>
            <span>
              {rotulos.depois}: {textoValor(depois)}
            </span>
            <span>
              Escala {numero(metrica.minimo, 0)}–{numero(metrica.maximo, 0)}
              {metrica.sentido === 'menor_melhor' ? ', menor é melhor' : metrica.sentido === 'maior_melhor' ? ', maior é melhor' : ''}
            </span>
          </div>
          {item.pareado ? (
            <p className="apoio" style={{ fontSize: 13 }}>
              Pareado ({item.pareado.pares} pessoas): {item.pareado.melhoraram} melhoraram, {item.pareado.iguais} ficaram iguais,{' '}
              {item.pareado.pioraram} pioraram. Diferença média {numero(item.pareado.mediaDiferenca)}.
            </p>
          ) : (
            <p className="apoio" style={{ fontSize: 13 }}>
              Comparação não pareada: média do grupo antes e depois.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Barras de respostas sobre lugares (contagens não são suprimidas). */
export function BarrasAdesao({ itens }: { itens: AdesaoItem[] }) {
  if (itens.length === 0) return <p className="vazio">Nenhuma coleta neste programa ainda.</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {itens.map((i) => (
        <div className="barra" key={i.coleta}>
          <span>
            {i.acao.nome} · {ROTULO_MOMENTO[i.momento]}
            <br />
            <span className="apoio" style={{ fontSize: 12 }}>
              {diaCurto(i.acao.inicio)}
            </span>
          </span>
          <span
            className="barra__trilho"
            role="img"
            aria-label={`${i.respostas} respostas de ${i.lugares} lugares`}
          >
            <span className="barra__valor" style={{ width: `${Math.min(100, (i.adesao ?? 0) * 100)}%`, display: 'block' }} />
          </span>
          <span>
            <strong>{percentual(i.adesao)}</strong>{' '}
            <span className="apoio" style={{ fontSize: 13 }}>
              {i.respostas}/{i.lugares}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Barras horizontais, % de pessoas por opção (práticas). */
export function BarrasCategorias({ dados, minimo = 5 }: { dados: Categorias; minimo?: number }) {
  if (dados.suprimido) return <ResultadoProtegido minimo={minimo} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {dados.opcoes.map((o) => (
        <div className="barra" key={o.valor}>
          <span>{o.rotulo}</span>
          <span className="barra__trilho" role="img" aria-label={`${o.rotulo}: ${percentual(o.pct)} das pessoas`}>
            <span className="barra__valor" style={{ width: `${Math.min(100, o.pct * 100)}%`, display: 'block' }} />
          </span>
          <span>
            <strong>{percentual(o.pct)}</strong>{' '}
            <span className="apoio" style={{ fontSize: 13 }}>
              {o.pessoas}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Barras por grupo ou cartão protegido (recorte some inteiro se um grupo tiver menos que o mínimo). */
export function BarrasRecorte({ dados, minimo = 5 }: { dados: Recorte; minimo?: number }) {
  if (dados.suprimido) {
    return (
      <ResultadoProtegido
        minimo={minimo}
        texto={`Recorte protegido: algum grupo tem menos de ${minimo} respostas.`}
      />
    );
  }
  const max = dados.metrica.maximo ?? Math.max(...dados.grupos.map((g) => g.media ?? 0), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {dados.grupos.map((g) => (
        <div className="barra" key={g.rotulo}>
          <span>
            {g.rotulo} <span className="selo-n">n = {g.n}</span>
          </span>
          <span className="barra__trilho" role="img" aria-label={`${g.rotulo}: média ${numero(g.media)}`}>
            <span className="barra__valor" style={{ width: `${((g.media ?? 0) / max) * 100}%`, display: 'block' }} />
          </span>
          <strong>{numero(g.media)}</strong>
        </div>
      ))}
    </div>
  );
}
