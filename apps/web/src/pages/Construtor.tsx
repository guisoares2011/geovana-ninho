import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AVISO_PERGUNTAS,
  RascunhoSalvar,
  TipoPergunta,
  type FormularioDetalhe,
  type Metrica,
  type Opcao,
  type Pergunta,
  type PerguntaPublica,
  type TipoEscala,
} from '@ninho/shared';
import { mensagemDeErro } from '../lib/api.ts';
import { useConsulta, useMutacao } from '../lib/consultas.ts';
import { ROTULO_MOMENTO, ROTULO_TIPO_PERGUNTA, dia } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Carregando, Cartao, Dialogo } from '../components/ui/Basicos.tsx';
import { Seletor } from '../components/ui/Seletor.tsx';
import { IconeMais } from '../components/ui/Icones.tsx';
import { PerguntaInterativa, type ValorResposta } from '../public/Pergunta.tsx';

type Editavel = {
  chave: string;
  secao: string;
  texto: string;
  ajuda: string;
  tipo: TipoPergunta;
  itens: Opcao[];
  rotuloMin: string;
  rotuloMax: string;
  obrigatoria: boolean;
  metricaId: string | null;
  demografica: boolean;
};

const ESCALA_PARA_PERGUNTA: Record<TipoEscala, TipoPergunta> = {
  escala_0_10: 'escala_0_10',
  likert_1_5: 'likert_1_5',
  sim_nao: 'sim_nao',
  numero: 'numero',
  categoria: 'multipla_escolha',
};

let contador = 0;
const novaChave = () => `p${Date.now().toString(36)}${(contador++).toString(36)}`;

function deServidor(p: Pergunta): Editavel {
  return {
    chave: p.id,
    secao: p.secao ?? '',
    texto: p.texto,
    ajuda: p.ajuda ?? '',
    tipo: p.tipo,
    itens: p.opcoes?.itens ?? [],
    rotuloMin: p.opcoes?.rotulos?.min ?? '',
    rotuloMax: p.opcoes?.rotulos?.max ?? '',
    obrigatoria: p.obrigatoria,
    metricaId: p.metricaId,
    demografica: p.demografica,
  };
}

function perguntaVazia(): Editavel {
  return {
    chave: novaChave(),
    secao: '',
    texto: '',
    ajuda: '',
    tipo: 'escala_0_10',
    itens: [],
    rotuloMin: '',
    rotuloMax: '',
    obrigatoria: true,
    metricaId: null,
    demografica: false,
  };
}

/** Gera o valor interno de uma opção a partir do rótulo (letras minúsculas, números e _). */
function valorDeRotulo(rotulo: string, usados: Set<string>): string {
  const base =
    rotulo
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50) || 'opcao';
  let valor = base;
  let i = 2;
  while (usados.has(valor)) valor = `${base}_${i++}`;
  usados.add(valor);
  return valor;
}

const ehEscolha = (t: TipoPergunta) => t === 'escolha_unica' || t === 'multipla_escolha';
const ehEscala = (t: TipoPergunta) => t === 'escala_0_10' || t === 'likert_1_5';

function paraEntrada(perguntas: Editavel[]) {
  return {
    perguntas: perguntas.map((p, i) => {
      const usados = new Set(p.itens.map((o) => o.valor).filter(Boolean));
      const itens = p.itens
        .filter((o) => o.rotulo.trim())
        .map((o) => ({ rotulo: o.rotulo.trim(), valor: o.valor || valorDeRotulo(o.rotulo, usados) }));
      const rotulos = ehEscala(p.tipo) && (p.rotuloMin.trim() || p.rotuloMax.trim())
        ? { ...(p.rotuloMin.trim() ? { min: p.rotuloMin.trim() } : {}), ...(p.rotuloMax.trim() ? { max: p.rotuloMax.trim() } : {}) }
        : undefined;
      const opcoes = ehEscolha(p.tipo) && !p.metricaId ? { itens, ...(rotulos ? { rotulos } : {}) } : rotulos ? { rotulos } : null;
      return {
        ordem: i + 1,
        secao: p.secao.trim() || null,
        texto: p.texto,
        ajuda: p.ajuda.trim() || null,
        tipo: p.tipo,
        opcoes,
        obrigatoria: p.obrigatoria,
        metricaId: p.metricaId,
        demografica: p.demografica,
      };
    }),
  };
}

function paraPublica(p: Editavel, metricas: Map<string, Metrica>): PerguntaPublica {
  const m = p.metricaId ? metricas.get(p.metricaId) : undefined;
  return {
    id: p.chave,
    ordem: 0,
    secao: p.secao || null,
    texto: p.texto || 'Escreva a pergunta',
    ajuda: p.ajuda || null,
    tipo: p.tipo,
    obrigatoria: p.obrigatoria,
    opcoes: ehEscolha(p.tipo) ? (m?.opcoes ?? p.itens.filter((o) => o.rotulo).map((o, i) => ({ rotulo: o.rotulo, valor: o.valor || `o${i}` }))) : null,
    rotulos: p.rotuloMin || p.rotuloMax ? { min: p.rotuloMin || undefined, max: p.rotuloMax || undefined } : null,
    minimo: m?.minimo ?? null,
    maximo: m?.maximo ?? null,
  };
}

export default function Construtor() {
  const { id = '' } = useParams();
  const consulta = useConsulta('obterFormulario', { params: { id } });
  const metricas = useConsulta('listarMetricas', { query: { limite: 200 } });

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError) return <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />;
  const f = consulta.data;
  const base = f.rascunho ?? f.versaoPublicada;
  return (
    <Editor
      key={`${base?.id ?? 'novo'}-${f.updatedAt}`}
      formulario={f}
      metricas={metricas.data?.itens ?? []}
    />
  );
}

function Editor({ formulario, metricas }: { formulario: FormularioDetalhe; metricas: Metrica[] }) {
  const navegar = useNavigate();
  const salvar = useMutacao('salvarRascunho');
  const publicar = useMutacao('publicarFormulario');
  const usarModelo = useMutacao('criarFormulario');
  const base = formulario.rascunho ?? formulario.versaoPublicada;
  const [perguntas, setPerguntas] = useState<Editavel[]>(() => [...(base?.perguntas ?? [])].sort((a, b) => a.ordem - b.ordem).map(deServidor));
  const [selecionada, setSelecionada] = useState(0);
  const [sujo, setSujo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);
  const mapaMetricas = useMemo(() => new Map(metricas.map((m) => [m.id, m])), [metricas]);
  const somenteLeitura = formulario.modelo;
  const proximaVersao = formulario.rascunho?.numero ?? (formulario.versaoPublicada?.numero ?? 0) + 1;
  const atual = perguntas[selecionada];

  function mudar(indice: number, parcial: Partial<Editavel>) {
    setPerguntas((ps) => ps.map((p, i) => (i === indice ? { ...p, ...parcial } : p)));
    setSujo(true);
    setAviso(null);
  }

  function mover(indice: number, delta: -1 | 1) {
    const destino = indice + delta;
    if (destino < 0 || destino >= perguntas.length) return;
    setPerguntas((ps) => {
      const copia = [...ps];
      const [item] = copia.splice(indice, 1);
      copia.splice(destino, 0, item!);
      return copia;
    });
    setSelecionada(destino);
    setSujo(true);
  }

  function remover(indice: number) {
    setPerguntas((ps) => ps.filter((_, i) => i !== indice));
    setSelecionada((s) => Math.max(0, Math.min(s, perguntas.length - 2)));
    setSujo(true);
  }

  function adicionar() {
    setPerguntas((ps) => [...ps, perguntaVazia()]);
    setSelecionada(perguntas.length);
    setSujo(true);
  }

  function escolherMetrica(indice: number, metricaId: string) {
    const p = perguntas[indice];
    if (!p) return;
    if (!metricaId) {
      mudar(indice, { metricaId: null });
      return;
    }
    const m = mapaMetricas.get(metricaId);
    if (!m) return;
    const tipo = m.tipoEscala === 'categoria' && ehEscolha(p.tipo) ? p.tipo : ESCALA_PARA_PERGUNTA[m.tipoEscala];
    mudar(indice, { metricaId, tipo, demografica: false, itens: [] });
  }

  async function salvarAgora(): Promise<boolean> {
    setErro(null);
    const entrada = paraEntrada(perguntas);
    const r = RascunhoSalvar.safeParse(entrada);
    if (!r.success) {
      const problema = r.error.issues[0];
      const indice = typeof problema?.path[1] === 'number' ? problema.path[1] : null;
      if (indice !== null) setSelecionada(indice);
      setErro(indice !== null ? `Pergunta ${indice + 1}: ${problema?.message}` : (problema?.message ?? 'Revise as perguntas.'));
      return false;
    }
    try {
      await salvar.mutateAsync({ params: { id: formulario.id }, corpo: r.data });
      setSujo(false);
      setAviso('Rascunho salvo.');
      return true;
    } catch (e) {
      setErro(mensagemDeErro(e));
      return false;
    }
  }

  async function publicarAgora() {
    if (sujo && !(await salvarAgora())) return;
    try {
      const v = await publicar.mutateAsync({ params: { id: formulario.id } });
      setAviso(`Versão ${v.numero} publicada. Coletas já criadas continuam na versão que usavam.`);
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  function copiarModelo() {
    usarModelo.mutate(
      { corpo: { nome: formulario.nome, momentoPadrao: formulario.momentoPadrao, descricao: formulario.descricao, aPartirDe: formulario.id } },
      { onSuccess: (novo) => navegar(`/formularios/${novo.id}`), onError: (e) => setErro(mensagemDeErro(e)) },
    );
  }

  const temRascunho = Boolean(formulario.rascunho) || sujo;

  return (
    <>
      <Cabecalho
        eyebrow={
          <>
            <Link to="/formularios">Formulários</Link>
            {formulario.momentoPadrao ? ` · ${ROTULO_MOMENTO[formulario.momentoPadrao]}` : ''}
            {formulario.modelo ? ' · modelo' : ''}
          </>
        }
        titulo={formulario.nome}
        acoes={
          somenteLeitura ? (
            <button type="button" className="botao" onClick={copiarModelo} disabled={usarModelo.isPending}>
              Usar este modelo
            </button>
          ) : (
            <>
              <button type="button" className="botao botao--secundario" onClick={() => setTestando(true)} disabled={perguntas.length === 0}>
                Testar como colaborador
              </button>
              <button type="button" className="botao botao--secundario" onClick={() => void salvarAgora()} disabled={!sujo || salvar.isPending}>
                {salvar.isPending ? 'Salvando…' : 'Salvar rascunho'}
              </button>
              <button
                type="button"
                className="botao"
                onClick={() => void publicarAgora()}
                disabled={!temRascunho || perguntas.length === 0 || publicar.isPending || salvar.isPending}
              >
                {publicar.isPending ? 'Publicando…' : `Publicar v${proximaVersao}`}
              </button>
            </>
          )
        }
      />

      <div className="linha">
        {formulario.versaoPublicada ? (
          <span className="selo">
            Versão publicada v{formulario.versaoPublicada.numero} · {dia(formulario.versaoPublicada.publicadaEm)}
          </span>
        ) : (
          <span className="selo selo--livre">Ainda não publicado</span>
        )}
        {!somenteLeitura && temRascunho && <span className="selo selo--atencao">Rascunho com alterações{sujo ? ' não salvas' : ''}</span>}
      </div>

      {somenteLeitura && (
        <p className="aviso aviso--neutro">Modelos não mudam. Use o modelo para criar um formulário seu e ajustar as perguntas.</p>
      )}
      {perguntas.length >= AVISO_PERGUNTAS && (
        <p className="aviso aviso--atencao" role="note">
          Este formulário tem {perguntas.length} perguntas. Formulários pré e pós funcionam melhor com até 3 perguntas.
        </p>
      )}
      {erro && (
        <p className="aviso aviso--atencao" role="alert">
          {erro}
        </p>
      )}
      {aviso && (
        <p className="aviso" role="status">
          {aviso}
        </p>
      )}

      <div className="construtor">
        <Cartao titulo="Perguntas">
          <ol className="lista-perguntas" aria-label="Perguntas do formulário">
            {perguntas.map((p, i) => {
              const m = p.metricaId ? mapaMetricas.get(p.metricaId) : undefined;
              return (
                <li key={p.chave}>
                  <button type="button" aria-current={i === selecionada} onClick={() => setSelecionada(i)}>
                    <span style={{ fontWeight: 600 }}>
                      {i + 1}. {p.texto || 'Pergunta sem texto'}
                    </span>
                    <span className="linha" style={{ gap: 6 }}>
                      {m ? (
                        <span className="selo">Campo mapeado: {m.nome}</span>
                      ) : p.demografica ? (
                        <span className="selo selo--livre">Demográfica</span>
                      ) : (
                        <span className="selo selo--livre">Livre</span>
                      )}
                      <span className="apoio" style={{ fontSize: 12 }}>
                        {ROTULO_TIPO_PERGUNTA[p.tipo]}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {!somenteLeitura && (
            <button type="button" className="botao botao--secundario" onClick={adicionar}>
              <IconeMais /> Adicionar pergunta
            </button>
          )}
        </Cartao>

        <Cartao titulo={atual ? `Pergunta ${selecionada + 1}` : 'Pergunta'}>
          {atual ? (
            <EdicaoPergunta
              pergunta={atual}
              metricas={metricas}
              mapaMetricas={mapaMetricas}
              somenteLeitura={somenteLeitura}
              aoMudar={(parcial) => mudar(selecionada, parcial)}
              aoEscolherMetrica={(mid) => escolherMetrica(selecionada, mid)}
              aoMover={(d) => mover(selecionada, d)}
              aoRemover={() => remover(selecionada)}
              primeira={selecionada === 0}
              ultima={selecionada === perguntas.length - 1}
            />
          ) : (
            <p className="vazio">Adicione a primeira pergunta.</p>
          )}
        </Cartao>

        <div className="construtor__previa">
          <p className="rotulo-numero" style={{ marginBottom: 8 }}>
            Prévia no celular
          </p>
          <div className="celular" aria-label="Prévia da pergunta">
            {atual ? <PreviaPergunta pergunta={paraPublica(atual, mapaMetricas)} /> : <p className="vazio">Sem perguntas.</p>}
          </div>
        </div>
      </div>

      {testando && (
        <TesteColaborador perguntas={perguntas.map((p) => paraPublica(p, mapaMetricas))} aoFechar={() => setTestando(false)} />
      )}
    </>
  );
}

function PreviaPergunta({ pergunta }: { pergunta: PerguntaPublica }) {
  const [valor, setValor] = useState<ValorResposta | undefined>();
  return <PerguntaInterativa pergunta={pergunta} valor={valor} aoMudar={setValor} />;
}

function EdicaoPergunta({
  pergunta: p,
  metricas,
  mapaMetricas,
  somenteLeitura,
  aoMudar,
  aoEscolherMetrica,
  aoMover,
  aoRemover,
  primeira,
  ultima,
}: {
  pergunta: Editavel;
  metricas: Metrica[];
  mapaMetricas: Map<string, Metrica>;
  somenteLeitura: boolean;
  aoMudar: (p: Partial<Editavel>) => void;
  aoEscolherMetrica: (id: string) => void;
  aoMover: (d: -1 | 1) => void;
  aoRemover: () => void;
  primeira: boolean;
  ultima: boolean;
}) {
  const metrica = p.metricaId ? mapaMetricas.get(p.metricaId) : undefined;
  const mapeada = Boolean(p.metricaId);
  const podeMapear = p.tipo !== 'texto_livre' && !p.demografica;
  const dis = somenteLeitura;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="campo">
        <span className="campo__rotulo">Texto da pergunta</span>
        <textarea className="entrada" rows={2} value={p.texto} disabled={dis} onChange={(e) => aoMudar({ texto: e.target.value })} />
      </label>
      <label className="campo">
        <span className="campo__rotulo">Ajuda (opcional)</span>
        <input className="entrada" value={p.ajuda} disabled={dis} onChange={(e) => aoMudar({ ajuda: e.target.value })} />
      </label>
      <div className="form-grade">
        <label className="campo">
          <span className="campo__rotulo">Tipo</span>
          <Seletor
            valor={p.tipo}
            disabled={dis || (mapeada && metrica?.tipoEscala !== 'categoria')}
            aoMudar={(v) => {
              const tipo = v as TipoPergunta;
              aoMudar({
                tipo,
                metricaId: tipo === 'texto_livre' ? null : p.metricaId,
                demografica: tipo === 'escolha_unica' ? p.demografica : false,
              });
            }}
            opcoes={TipoPergunta.options
              .filter((t) => !mapeada || metrica?.tipoEscala !== 'categoria' || ehEscolha(t))
              .map((t) => ({ valor: t, rotulo: ROTULO_TIPO_PERGUNTA[t] }))}
          />
          {mapeada && <span className="campo__ajuda">A escala vem da métrica e não muda aqui.</span>}
        </label>
        <label className="campo">
          <span className="campo__rotulo">Seção (opcional)</span>
          <input className="entrada" value={p.secao} disabled={dis} onChange={(e) => aoMudar({ secao: e.target.value })} />
        </label>
      </div>

      <label className="campo">
        <span className="campo__rotulo">Métrica do catálogo</span>
        <Seletor
          valor={p.metricaId ?? ''}
          disabled={dis || !podeMapear}
          aoMudar={aoEscolherMetrica}
          opcoes={[
            { valor: '', rotulo: 'Sem métrica (pergunta livre)' },
            ...metricas.map((m) => ({ valor: m.id, rotulo: `${m.nome} · ${m.dominio}` })),
          ]}
        />
        <span className="campo__ajuda">
          {p.tipo === 'texto_livre'
            ? 'Texto livre não é ligado a métrica.'
            : p.demografica
              ? 'Pergunta demográfica serve só para recorte.'
              : metrica
                ? `${metrica.descricao ?? metrica.nome}. Compara esta pergunta com outras ações e empresas.`
                : 'Ligar a uma métrica permite comparar ações e empresas.'}
        </span>
      </label>

      <div className="linha">
        <label className="caixa-marcar">
          <input type="checkbox" checked={p.obrigatoria} disabled={dis} onChange={(e) => aoMudar({ obrigatoria: e.target.checked })} />
          Obrigatória
        </label>
        <label className="caixa-marcar">
          <input
            type="checkbox"
            checked={p.demografica}
            disabled={dis || mapeada}
            onChange={(e) =>
              aoMudar({ demografica: e.target.checked, tipo: e.target.checked ? 'escolha_unica' : p.tipo, metricaId: e.target.checked ? null : p.metricaId })
            }
          />
          Demográfica (só para recorte)
        </label>
      </div>

      {ehEscala(p.tipo) && (
        <div className="form-grade">
          <label className="campo">
            <span className="campo__rotulo">Rótulo do menor valor</span>
            <input className="entrada" placeholder="nada" value={p.rotuloMin} disabled={dis} onChange={(e) => aoMudar({ rotuloMin: e.target.value })} />
          </label>
          <label className="campo">
            <span className="campo__rotulo">Rótulo do maior valor</span>
            <input className="entrada" placeholder="muito" value={p.rotuloMax} disabled={dis} onChange={(e) => aoMudar({ rotuloMax: e.target.value })} />
          </label>
        </div>
      )}

      {ehEscolha(p.tipo) &&
        (metrica ? (
          <div className="campo">
            <span className="campo__rotulo">Opções (da métrica)</span>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {(metrica.opcoes ?? []).map((o) => (
                <li key={o.valor}>{o.rotulo}</li>
              ))}
            </ul>
          </div>
        ) : (
          <EditorOpcoes itens={p.itens} desabilitado={dis} aoMudar={(itens) => aoMudar({ itens })} />
        ))}

      {!dis && (
        <div className="linha" style={{ justifyContent: 'space-between', borderTop: '1px solid var(--areia)', paddingTop: 12 }}>
          <div className="linha">
            <button type="button" className="botao botao--secundario botao--pequeno" disabled={primeira} onClick={() => aoMover(-1)}>
              Subir
            </button>
            <button type="button" className="botao botao--secundario botao--pequeno" disabled={ultima} onClick={() => aoMover(1)}>
              Descer
            </button>
          </div>
          <button type="button" className="botao botao--perigo botao--pequeno" onClick={aoRemover}>
            Remover pergunta
          </button>
        </div>
      )}
    </div>
  );
}

function EditorOpcoes({ itens, desabilitado, aoMudar }: { itens: Opcao[]; desabilitado: boolean; aoMudar: (i: Opcao[]) => void }) {
  const lista = itens.length ? itens : [];
  return (
    <fieldset className="campo" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="campo__rotulo" style={{ marginBottom: 6 }}>
        Opções
      </legend>
      {lista.map((o, i) => (
        <div key={i} className="linha" style={{ flexWrap: 'nowrap' }}>
          <input
            className="entrada"
            aria-label={`Opção ${i + 1}`}
            value={o.rotulo}
            disabled={desabilitado}
            onChange={(e) => aoMudar(lista.map((x, j) => (j === i ? { ...x, rotulo: e.target.value } : x)))}
          />
          {!desabilitado && (
            <button
              type="button"
              className="botao botao--texto botao--pequeno"
              aria-label={`Remover opção ${i + 1}`}
              onClick={() => aoMudar(lista.filter((_, j) => j !== i))}
            >
              Remover
            </button>
          )}
        </div>
      ))}
      {!desabilitado && (
        <div>
          <button type="button" className="botao botao--secundario botao--pequeno" onClick={() => aoMudar([...lista, { valor: '', rotulo: '' }])}>
            Adicionar opção
          </button>
        </div>
      )}
    </fieldset>
  );
}

function TesteColaborador({ perguntas, aoFechar }: { perguntas: PerguntaPublica[]; aoFechar: () => void }) {
  const [indice, setIndice] = useState(0);
  const [valores, setValores] = useState<Record<string, ValorResposta | undefined>>({});
  const p = perguntas[indice];
  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Testar como colaborador">
      <p className="apoio" style={{ fontSize: 13 }}>
        Nada do que você marcar aqui é enviado. Pergunta {indice + 1} de {perguntas.length}.
      </p>
      <div className="celular" style={{ minHeight: 0 }}>
        {p && (
          <PerguntaInterativa
            key={p.id}
            pergunta={p}
            valor={valores[p.id]}
            aoMudar={(v) => setValores((x) => ({ ...x, [p.id]: v }))}
          />
        )}
      </div>
      <div className="acoes-form">
        <button type="button" className="botao botao--secundario" disabled={indice === 0} onClick={() => setIndice(indice - 1)}>
          Voltar
        </button>
        {indice < perguntas.length - 1 ? (
          <button type="button" className="botao" onClick={() => setIndice(indice + 1)}>
            Próxima
          </button>
        ) : (
          <button type="button" className="botao" onClick={aoFechar}>
            Terminar teste
          </button>
        )}
      </div>
    </Dialogo>
  );
}
