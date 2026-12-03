/**
 * Página pública da coleta (`/r/:token`), mobile-first e sem login (spec 05).
 * Não guarda nada que identifique a pessoa: só o código aleatório do aparelho, por programa,
 * que o backend devolve e grava como HMAC.
 */
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  FRASE_ASSINATURA,
  chaveAparelho,
  chaveRespondida,
  type FormularioPublico,
  type ItemResposta,
  type RespostaEnviada,
} from '@ninho/shared';
import { ErroApi, chamarPublica } from '../lib/api.ts';
import { Bolinhas, PerguntaInterativa, respondida, type ValorResposta } from './Pergunta.tsx';

type Etapa =
  | { tipo: 'carregando' }
  | { tipo: 'inexistente' }
  | { tipo: 'falha'; mensagem: string }
  | { tipo: 'indisponivel'; status: 'agendada' | 'fechada' }
  | { tipo: 'abertura' }
  | { tipo: 'pergunta'; indice: number }
  | { tipo: 'obrigado'; resposta: RespostaEnviada };

const fmtProxima = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Navegador sem armazenamento local: a resposta conta só na média do grupo.
  }
}

function paraItem(perguntaId: string, v: ValorResposta): ItemResposta {
  if (v.tipo === 'num') return { perguntaId, valorNum: v.valor };
  if (v.tipo === 'texto') return { perguntaId, valorTexto: v.valor.trim() };
  return { perguntaId, valorOpcoes: v.valor };
}

export default function PaginaPublica() {
  const { token = '' } = useParams();
  const [dados, setDados] = useState<FormularioPublico | null>(null);
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'carregando' });
  const [concordo, setConcordo] = useState(false);
  const [respostas, setRespostas] = useState<Record<string, ValorResposta | undefined>>({});
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [jaRespondeu] = useState(() => ler(chaveRespondida(token)) !== null);
  const inicio = useRef<number | null>(null);
  const titulo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = 'Ninho';
    const controle = new AbortController();
    chamarPublica('obterFormulario', { params: { token }, sinal: controle.signal })
      .then((r) => {
        setDados(r);
        if (r.coleta.status === 'aberta') setEtapa({ tipo: 'abertura' });
        else setEtapa({ tipo: 'indisponivel', status: r.coleta.status });
      })
      .catch((e: unknown) => {
        if (controle.signal.aborted) return;
        if (e instanceof ErroApi && (e.codigo === 'coleta_inexistente' || e.codigo === 'nao_encontrado')) {
          setEtapa({ tipo: 'inexistente' });
        } else if (e instanceof ErroApi && (e.codigo === 'coleta_fechada' || e.codigo === 'coleta_agendada')) {
          setEtapa({ tipo: 'indisponivel', status: e.codigo === 'coleta_fechada' ? 'fechada' : 'agendada' });
        } else {
          setEtapa({ tipo: 'falha', mensagem: e instanceof ErroApi ? e.mensagem : 'Não foi possível carregar o formulário.' });
        }
      });
    return () => controle.abort();
  }, [token]);

  // Leva o foco para o topo a cada tela, para leitores de tela e teclado.
  useEffect(() => {
    titulo.current?.focus();
    window.scrollTo?.(0, 0);
  }, [etapa]);

  if (etapa.tipo === 'carregando') {
    return (
      <div className="publica">
        <main className="publica__miolo">
          <Bolinhas />
          <p className="apoio" role="status">
            Carregando…
          </p>
        </main>
      </div>
    );
  }

  if (etapa.tipo === 'inexistente' || etapa.tipo === 'indisponivel' || etapa.tipo === 'falha') {
    const texto =
      etapa.tipo === 'inexistente'
        ? { t: 'Link não encontrado', p: 'Confira se o endereço está completo ou peça um novo link a quem conduz o encontro.' }
        : etapa.tipo === 'falha'
          ? { t: 'Não foi possível abrir agora', p: `${etapa.mensagem} Tente de novo em instantes.` }
          : etapa.status === 'agendada'
            ? { t: 'Este formulário ainda não abriu', p: 'Volte no horário combinado. Obrigada pelo interesse em participar.' }
            : { t: 'Este formulário já foi encerrado', p: 'As respostas desta etapa já foram recebidas. Obrigada pelo cuidado em participar.' };
    return (
      <div className="publica">
        <main className="publica__miolo">
          <Bolinhas />
          <div ref={titulo} tabIndex={-1} style={{ outline: 'none' }}>
            <h1 className="publica__titulo">{texto.t}</h1>
          </div>
          <p>{texto.p}</p>
        </main>
      </div>
    );
  }

  if (!dados || dados.coleta.status !== 'aberta') return null;
  const coleta = dados.coleta;
  const perguntas = [...dados.perguntas].sort((a, b) => a.ordem - b.ordem);

  if (etapa.tipo === 'obrigado') {
    const proxima = etapa.resposta.proximaAcao;
    return (
      <div className="obrigado">
        <main className="publica__miolo" style={{ justifyContent: 'center' }}>
          <div ref={titulo} tabIndex={-1} style={{ outline: 'none' }}>
            <h1 className="publica__titulo">Obrigada por responder</h1>
          </div>
          <p>Suas respostas foram recebidas de forma anônima.</p>
          <p className="obrigado__frase">{FRASE_ASSINATURA}</p>
          {proxima && (
            <section className="cartao" aria-label="Próximo encontro">
              <p className="rotulo-numero">Próximo encontro</p>
              <p style={{ fontFamily: 'var(--fonte-titulo)', fontSize: 22, color: 'var(--petroleo)', fontWeight: 700 }}>
                {proxima.nome}
              </p>
              <p style={{ textTransform: 'capitalize' }}>{fmtProxima.format(new Date(proxima.inicio))}</p>
            </section>
          )}
        </main>
      </div>
    );
  }

  if (etapa.tipo === 'abertura') {
    return (
      <div className="publica">
        <main className="publica__miolo">
          <Bolinhas />
          <div ref={titulo} tabIndex={-1} style={{ outline: 'none' }}>
            <p className="eyebrow">
              {coleta.programaNome} · {coleta.empresaNome}
            </p>
            <h1 className="publica__titulo">{coleta.acaoNome}</h1>
          </div>
          <p className="apoio">
            Leva 1 minuto · {perguntas.length} {perguntas.length === 1 ? 'pergunta' : 'perguntas'}
          </p>
          {jaRespondeu && (
            <p className="aviso aviso--neutro" role="note">
              Este aparelho já respondeu este formulário. Se o celular é compartilhado, pode seguir normalmente.
            </p>
          )}
          <section className="cartao" aria-labelledby="termo">
            <h2 id="termo" className="cartao__titulo">
              Sobre o anonimato
            </h2>
            <p style={{ whiteSpace: 'pre-line' }}>{coleta.consentimento}</p>
            <label className="caixa-marcar">
              <input type="checkbox" checked={concordo} onChange={(e) => setConcordo(e.target.checked)} />
              <span>Li e concordo</span>
            </label>
          </section>
          <button
            type="button"
            className="botao"
            disabled={!concordo || perguntas.length === 0}
            onClick={() => {
              inicio.current = Date.now();
              setEtapa({ tipo: 'pergunta', indice: 0 });
            }}
          >
            Começar
          </button>
        </main>
      </div>
    );
  }

  const indice = etapa.indice;
  const pergunta = perguntas[indice];
  if (!pergunta) return null;
  const ultima = indice === perguntas.length - 1;
  const atual = respostas[pergunta.id];
  const podeSeguir = !pergunta.obrigatoria || respondida(atual);

  async function enviar() {
    setEnviando(true);
    setErroEnvio(null);
    const itens = perguntas.flatMap((p) => {
      const v = respostas[p.id];
      return v && respondida(v) ? [paraItem(p.id, v)] : [];
    });
    const duracaoSeg = inicio.current ? Math.round((Date.now() - inicio.current) / 1000) : null;
    try {
      const resposta = await chamarPublica('enviarResposta', {
        params: { token },
        corpo: { aparelho: ler(chaveAparelho(coleta.programaRef)), duracaoSeg, itens },
      });
      gravar(chaveAparelho(coleta.programaRef), resposta.aparelho);
      gravar(chaveRespondida(token), '1');
      setEtapa({ tipo: 'obrigado', resposta });
    } catch (e) {
      if (e instanceof ErroApi && (e.codigo === 'coleta_fechada' || e.codigo === 'coleta_agendada')) {
        setErroEnvio('Este formulário foi encerrado enquanto você respondia. Obrigada pelo cuidado.');
      } else if (e instanceof ErroApi && e.codigo === 'muitas_requisicoes') {
        setErroEnvio('Muitos envios deste local agora. Espere um pouco e tente de novo.');
      } else {
        setErroEnvio(e instanceof ErroApi ? e.mensagem : 'Não foi possível enviar. Confira a internet e tente de novo.');
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="publica">
      <main className="publica__miolo">
        <div ref={titulo} tabIndex={-1} style={{ outline: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="apoio" style={{ fontSize: 13 }}>
            Pergunta {indice + 1} de {perguntas.length}
          </p>
          <div
            className="progresso"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={perguntas.length}
            aria-valuenow={indice + 1}
            aria-label="Progresso"
          >
            <div className="progresso__valor" style={{ width: `${((indice + 1) / perguntas.length) * 100}%` }} />
          </div>
        </div>
        <PerguntaInterativa
          key={pergunta.id}
          pergunta={pergunta}
          valor={atual}
          aoMudar={(v) => setRespostas((r) => ({ ...r, [pergunta.id]: v }))}
        />
        {erroEnvio && (
          <p className="aviso aviso--atencao" role="alert">
            {erroEnvio}
          </p>
        )}
        <div className="publica__rodape">
          <button
            type="button"
            className="botao botao--secundario"
            onClick={() => (indice === 0 ? setEtapa({ tipo: 'abertura' }) : setEtapa({ tipo: 'pergunta', indice: indice - 1 }))}
          >
            Voltar
          </button>
          {ultima ? (
            <button type="button" className="botao" disabled={!podeSeguir || enviando} onClick={() => void enviar()}>
              {enviando ? 'Enviando…' : 'Enviar'}
            </button>
          ) : (
            <button type="button" className="botao" disabled={!podeSeguir} onClick={() => setEtapa({ tipo: 'pergunta', indice: indice + 1 })}>
              {pergunta.obrigatoria || respondida(atual) ? 'Próxima' : 'Pular'}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
