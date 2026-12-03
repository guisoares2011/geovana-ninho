/**
 * Uma pergunta do formulário público. Usada na página `/r/:token` e na prévia do construtor.
 * Não importa nada do painel (Recharts, supabase-js) para o pacote público ficar leve.
 */
import { TAMANHO_MAX_TEXTO, type PerguntaPublica } from '@ninho/shared';

export type ValorResposta =
  | { tipo: 'num'; valor: number }
  | { tipo: 'texto'; valor: string }
  | { tipo: 'opcoes'; valor: string[] };

export function respondida(v: ValorResposta | undefined): boolean {
  if (!v) return false;
  if (v.tipo === 'num') return Number.isFinite(v.valor);
  if (v.tipo === 'texto') return v.valor.trim().length > 0;
  return v.valor.length > 0;
}

const ESCALA_0_10 = Array.from({ length: 11 }, (_, i) => i);
const LIKERT = [1, 2, 3, 4, 5];

export function PerguntaInterativa({
  pergunta,
  valor,
  aoMudar,
}: {
  pergunta: PerguntaPublica;
  valor: ValorResposta | undefined;
  aoMudar: (v: ValorResposta | undefined) => void;
}) {
  const idTitulo = `pergunta-${pergunta.id}`;
  const num = valor?.tipo === 'num' ? valor.valor : undefined;
  const opcoes = valor?.tipo === 'opcoes' ? valor.valor : [];

  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
      {pergunta.secao && <p className="eyebrow">{pergunta.secao}</p>}
      <legend className="publica__pergunta" id={idTitulo} style={{ padding: 0, marginBottom: 4 }}>
        {pergunta.texto}
      </legend>
      {pergunta.ajuda && <p className="apoio">{pergunta.ajuda}</p>}
      {!pergunta.obrigatoria && (
        <p className="apoio" style={{ fontSize: 13 }}>
          Opcional
        </p>
      )}

      {(pergunta.tipo === 'escala_0_10' || pergunta.tipo === 'likert_1_5') && (
        <>
          <div className={`escala ${pergunta.tipo === 'likert_1_5' ? 'escala--5' : ''}`} role="group" aria-labelledby={idTitulo}>
            {(pergunta.tipo === 'escala_0_10' ? ESCALA_0_10 : LIKERT).map((n) => (
              <button key={n} type="button" aria-pressed={num === n} onClick={() => aoMudar({ tipo: 'num', valor: n })}>
                {n}
              </button>
            ))}
          </div>
          {(pergunta.rotulos?.min || pergunta.rotulos?.max) && (
            <div className="escala__rotulos" aria-hidden="true">
              <span>
                {pergunta.tipo === 'escala_0_10' ? '0' : '1'} = {pergunta.rotulos?.min ?? ''}
              </span>
              <span>
                {pergunta.tipo === 'escala_0_10' ? '10' : '5'} = {pergunta.rotulos?.max ?? ''}
              </span>
            </div>
          )}
        </>
      )}

      {pergunta.tipo === 'sim_nao' && (
        <div className="escala" style={{ gridTemplateColumns: '1fr 1fr' }} role="group" aria-labelledby={idTitulo}>
          <button type="button" aria-pressed={num === 1} onClick={() => aoMudar({ tipo: 'num', valor: 1 })}>
            Sim
          </button>
          <button type="button" aria-pressed={num === 0} onClick={() => aoMudar({ tipo: 'num', valor: 0 })}>
            Não
          </button>
        </div>
      )}

      {pergunta.tipo === 'escolha_unica' && (
        <div className="opcoes-publicas" role="radiogroup" aria-labelledby={idTitulo}>
          {(pergunta.opcoes ?? []).map((o) => (
            <button
              key={o.valor}
              type="button"
              role="radio"
              className="opcao-publica"
              aria-checked={opcoes[0] === o.valor}
              onClick={() => aoMudar({ tipo: 'opcoes', valor: [o.valor] })}
            >
              {o.rotulo}
            </button>
          ))}
        </div>
      )}

      {pergunta.tipo === 'multipla_escolha' && (
        <div className="opcoes-publicas" role="group" aria-labelledby={idTitulo}>
          <p className="apoio" style={{ fontSize: 13 }}>
            Pode marcar mais de uma.
          </p>
          {(pergunta.opcoes ?? []).map((o) => {
            const marcada = opcoes.includes(o.valor);
            return (
              <button
                key={o.valor}
                type="button"
                role="checkbox"
                className="opcao-publica"
                aria-checked={marcada}
                onClick={() => {
                  const novo = marcada ? opcoes.filter((x) => x !== o.valor) : [...opcoes, o.valor];
                  aoMudar(novo.length ? { tipo: 'opcoes', valor: novo } : undefined);
                }}
              >
                {o.rotulo}
              </button>
            );
          })}
        </div>
      )}

      {pergunta.tipo === 'numero' && (
        <input
          className="entrada"
          type="number"
          inputMode="decimal"
          aria-labelledby={idTitulo}
          min={pergunta.minimo ?? undefined}
          max={pergunta.maximo ?? undefined}
          value={num ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            aoMudar(v === '' ? undefined : { tipo: 'num', valor: Number(v) });
          }}
          style={{ fontSize: 22, minHeight: 56 }}
        />
      )}

      {pergunta.tipo === 'texto_livre' && (
        <>
          <textarea
            className="entrada"
            aria-labelledby={idTitulo}
            maxLength={TAMANHO_MAX_TEXTO}
            rows={5}
            value={valor?.tipo === 'texto' ? valor.valor : ''}
            onChange={(e) => aoMudar(e.target.value ? { tipo: 'texto', valor: e.target.value } : undefined)}
          />
          <p className="apoio" style={{ fontSize: 13 }}>
            Não escreva nomes nem detalhes que identifiquem alguém. {valor?.tipo === 'texto' ? valor.valor.length : 0}/
            {TAMANHO_MAX_TEXTO}
          </p>
        </>
      )}
    </fieldset>
  );
}

/** Bolinhas da marca, no topo da página pública. */
export function Bolinhas() {
  const cores = ['#B9DB97', '#E3EFD4', '#B9DB97', '#316E36', '#B9DB97', '#E3EFD4', '#B9DB97'];
  return (
    <div className="publica__bolinhas" aria-hidden="true">
      {cores.map((c, i) => (
        <span key={i} style={{ background: c }} />
      ))}
    </div>
  );
}
