import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ColetaCriar, Momento, type Coleta, type ColetaComResultado } from '@ninho/shared';
import { baixarQr, mensagemDeErro } from '../lib/api.ts';
import { useConsulta, useMutacao } from '../lib/consultas.ts';
import { useErros } from '../lib/formularios.ts';
import {
  ROTULO_FORMATO,
  ROTULO_MOMENTO,
  ROTULO_TIPO_ACAO,
  dataHora,
  isoParaLocal,
  localParaIso,
} from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Campo, Carregando, Cartao, Dialogo, SeloStatus } from '../components/ui/Basicos.tsx';
import { Seletor } from '../components/ui/Seletor.tsx';
import { CampoLink } from '../components/ui/CampoLink.tsx';
import { DialogoAcao } from '../components/dialogos/DialogoAcao.tsx';
import { AntesDepoisLista } from '../components/charts/Graficos.tsx';
import { ResultadoDaColeta } from '../components/charts/Panoramas.tsx';
import { BotaoPedidoRelatorio } from '../components/BotaoPedidoRelatorio.tsx';
import { IconeMais } from '../components/ui/Icones.tsx';

export default function AcaoPagina() {
  const { id = '' } = useParams();
  const consulta = useConsulta('obterAcao', { params: { id } });
  const resultados = useConsulta('resultadosAcao', { params: { id } });
  const [dialogo, setDialogo] = useState<'editar' | 'coleta' | null>(null);

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError) return <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />;
  const acao = consulta.data;

  return (
    <>
      <Cabecalho
        eyebrow={
          <>
            <Link to={`/empresas/${acao.empresa.id}?programa=${acao.programa.id}`}>{acao.empresa.nome}</Link> · {acao.programa.nome}
          </>
        }
        titulo={acao.nome}
        acoes={
          <>
            <button type="button" className="botao botao--secundario" onClick={() => setDialogo('editar')}>
              Editar ação
            </button>
            <button type="button" className="botao" onClick={() => setDialogo('coleta')}>
              <IconeMais /> Nova coleta
            </button>
          </>
        }
      />
      <div className="grade">
        <div className="cartao">
          <p className="rotulo-numero">Quando</p>
          <p style={{ fontWeight: 600 }}>{dataHora(acao.inicio)}</p>
          {acao.duracaoMin && <p className="apoio">{acao.duracaoMin} minutos</p>}
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Tipo e formato</p>
          <p style={{ fontWeight: 600 }}>
            {ROTULO_TIPO_ACAO[acao.tipo]} · {ROTULO_FORMATO[acao.formato]}
          </p>
          {acao.local && <p className="apoio">{acao.local}</p>}
        </div>
        <div className="cartao">
          <p className="rotulo-numero">Lugares</p>
          <p className="numero">{acao.lugares}</p>
          {acao.tema && <p className="apoio">Tema: {acao.tema}</p>}
        </div>
      </div>

      <div className="linha" style={{ justifyContent: 'flex-end' }}>
        <BotaoPedidoRelatorio programaId={acao.programa.id} acaoId={acao.id} />
      </div>

      {resultados.data && resultados.data.antesDepois.estado !== 'sem_pre_e_pos' && (
        <Cartao titulo="Antes e depois">
          {resultados.data.antesDepois.estado === 'aguardando' ? (
            <p className="aviso aviso--neutro">O antes e depois aparece quando o pré e o pós estiverem fechados.</p>
          ) : (
            <AntesDepoisLista
              itens={resultados.data.antesDepois.itens}
              minimo={resultados.data.minimoRespostas}
              rotulos={{ antes: 'Pré', depois: 'Pós' }}
            />
          )}
        </Cartao>
      )}
      {resultados.isError && <CaixaErro erro={resultados.error} aoTentar={() => void resultados.refetch()} />}

      <h2 className="cartao__titulo">Coletas</h2>
      {acao.coletas.length === 0 ? (
        <div className="cartao">
          <p>Nenhuma coleta ainda. Crie uma para gerar o link e o QR code.</p>
          <div>
            <button type="button" className="botao" onClick={() => setDialogo('coleta')}>
              Criar coleta
            </button>
          </div>
        </div>
      ) : (
        acao.coletas.map((c) => (
          <CartaoColeta
            key={c.id}
            coleta={c}
            resultado={resultados.data?.coletas.find((r) => r.id === c.id)}
            minimo={resultados.data?.minimoRespostas ?? 5}
          />
        ))
      )}

      {dialogo === 'editar' && <DialogoAcao programaId={acao.programa.id} acao={acao} aoFechar={() => setDialogo(null)} />}
      {dialogo === 'coleta' && <DialogoColeta acaoId={acao.id} jaTem={acao.coletas.map((c) => c.momento)} aoFechar={() => setDialogo(null)} />}
    </>
  );
}

/**
 * Cartão da coleta. Aberta ou agendada: link, QR e contagem. Fechada: o resultado da coleta, com link e QR recolhidos
 * (decisão de 21/11/2026: resultado só depois de fechar, regra aplicada no banco).
 */
function CartaoColeta({ coleta, resultado, minimo }: { coleta: Coleta; resultado?: ColetaComResultado; minimo: number }) {
  const atualizar = useMutacao('atualizarColeta');
  const [erro, setErro] = useState<string | null>(null);
  const [janela, setJanela] = useState(false);
  const [verLink, setVerLink] = useState(false);
  const fechada = coleta.status === 'fechada';

  function agir(acao: 'abrir' | 'fechar' | 'reabrir') {
    setErro(null);
    atualizar.mutate({ params: { id: coleta.id }, corpo: { acao } }, { onError: (e) => setErro(mensagemDeErro(e)) });
  }

  return (
    <section className="cartao" aria-label={`Coleta ${ROTULO_MOMENTO[coleta.momento]}`}>
      <div className="cartao__cabecalho">
        <div>
          <div className="linha" style={{ gap: 10 }}>
            <h3 className="cartao__titulo">{ROTULO_MOMENTO[coleta.momento]}</h3>
            <SeloStatus status={coleta.status} />
          </div>
          <p className="apoio" style={{ fontSize: 14 }}>
            {coleta.formularioNome} v{coleta.versaoNumero} · {coleta.respostas} respostas de {coleta.lugares} lugares
            {coleta.limiteRespostas ? ` · limite de ${coleta.limiteRespostas} respostas` : ''}
            {coleta.pareia ? '' : ' · sem pareamento'}
          </p>
          <p className="apoio" style={{ fontSize: 13 }}>
            {coleta.abreEm ? `Abre ${dataHora(coleta.abreEm)}` : 'Abertura manual'}
            {coleta.fechaEm ? ` · fecha ${dataHora(coleta.fechaEm)}` : ''}
          </p>
        </div>
        <div className="linha">
          {coleta.status === 'agendada' && (
            <button type="button" className="botao botao--pequeno" disabled={atualizar.isPending} onClick={() => agir('abrir')}>
              Abrir agora
            </button>
          )}
          {coleta.status === 'aberta' && (
            <button type="button" className="botao botao--perigo botao--pequeno" disabled={atualizar.isPending} onClick={() => agir('fechar')}>
              Fechar coleta
            </button>
          )}
          {coleta.status === 'fechada' && (
            <button type="button" className="botao botao--secundario botao--pequeno" disabled={atualizar.isPending} onClick={() => agir('reabrir')}>
              Reabrir
            </button>
          )}
          <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setJanela(true)}>
            Janela
          </button>
        </div>
      </div>
      {erro && (
        <p className="aviso aviso--atencao" role="alert">
          {erro}
        </p>
      )}
      {fechada ? (
        <>
          {resultado === undefined ? (
            <Carregando texto="Carregando resultado…" />
          ) : resultado.resultado ? (
            <ResultadoDaColeta resultado={resultado.resultado} minimo={minimo} />
          ) : (
            <p className="vazio">O resultado aparece em instantes.</p>
          )}
          <div className="recolhido">
            <span className="apoio" style={{ fontSize: 13 }}>
              Ao reabrir, o resultado some até a coleta fechar de novo.
            </span>
            <button type="button" className="botao botao--texto botao--pequeno" aria-expanded={verLink} onClick={() => setVerLink(!verLink)}>
              {verLink ? 'Esconder link e QR' : 'Mostrar link e QR'}
            </button>
          </div>
          {verLink && (
            <>
              <CampoLink url={coleta.link} />
              <Qr coletaId={coleta.id} token={coleta.token} />
            </>
          )}
        </>
      ) : (
        <>
          <CampoLink url={coleta.link} />
          <Qr coletaId={coleta.id} token={coleta.token} />
          <p className="apoio" style={{ fontSize: 13 }}>
            O resultado aparece aqui quando a coleta fechar.
          </p>
        </>
      )}
      {janela && <DialogoJanela coleta={coleta} aoFechar={() => setJanela(false)} />}
    </section>
  );
}

function Qr({ coletaId, token }: { coletaId: string; token: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [projetando, setProjetando] = useState(false);

  useEffect(() => {
    let ativo = true;
    let criada: string | null = null;
    baixarQr(coletaId, 'svg', 512)
      .then((blob) => {
        if (!ativo) return;
        criada = URL.createObjectURL(blob);
        setUrl(criada);
      })
      .catch((e: unknown) => ativo && setErro(mensagemDeErro(e)));
    return () => {
      ativo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [coletaId]);

  async function baixar(formato: 'png' | 'svg') {
    try {
      const blob = await baixarQr(coletaId, formato, formato === 'png' ? 1024 : 512);
      const link = document.createElement('a');
      const href = URL.createObjectURL(blob);
      link.href = href;
      link.download = `ninho-coleta-${token}.${formato}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  return (
    <div className="linha" style={{ alignItems: 'flex-start', gap: 20 }}>
      <div
        style={{
          width: 140,
          height: 140,
          border: '1px solid var(--areia)',
          borderRadius: 16,
          display: 'grid',
          placeItems: 'center',
          background: '#fff',
          overflow: 'hidden',
        }}
      >
        {url ? <img src={url} alt="QR code da coleta" width={128} height={128} /> : <span className="apoio" style={{ fontSize: 13 }}>{erro ? 'QR indisponível' : 'Gerando QR…'}</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button type="button" className="botao botao--secundario botao--pequeno" disabled={!url} onClick={() => setProjetando(true)}>
          Projetar QR code
        </button>
        <button type="button" className="botao botao--secundario botao--pequeno" onClick={() => void baixar('png')}>
          Baixar PNG
        </button>
        <button type="button" className="botao botao--secundario botao--pequeno" onClick={() => void baixar('svg')}>
          Baixar SVG
        </button>
        {erro && <span className="campo__erro">{erro}</span>}
      </div>
      {projetando && url && (
        <Dialogo aberto aoFechar={() => setProjetando(false)} titulo="Aponte a câmera do celular">
          <img src={url} alt="QR code da coleta" style={{ width: '100%', height: 'auto' }} />
          <button type="button" className="botao" onClick={() => setProjetando(false)}>
            Fechar
          </button>
        </Dialogo>
      )}
    </div>
  );
}

function DialogoJanela({ coleta, aoFechar }: { coleta: Coleta; aoFechar: () => void }) {
  const atualizar = useMutacao('atualizarColeta');
  const [abre, setAbre] = useState(isoParaLocal(coleta.abreEm));
  const [fecha, setFecha] = useState(isoParaLocal(coleta.fechaEm));
  const [erro, setErro] = useState<string | null>(null);

  function salvar(e: FormEvent) {
    e.preventDefault();
    atualizar.mutate(
      { params: { id: coleta.id }, corpo: { abreEm: localParaIso(abre), fechaEm: localParaIso(fecha) } },
      { onSuccess: aoFechar, onError: (x) => setErro(mensagemDeErro(x)) },
    );
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Janela da coleta">
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="apoio" style={{ fontSize: 14 }}>
          A coleta abre e fecha sozinha nesses horários (Brasília). Abrir ou fechar manualmente tem prioridade sobre a janela.
        </p>
        <div className="form-grade">
          <Campo rotulo="Abre em">{(p) => <input {...p} className="entrada" type="datetime-local" value={abre} onChange={(e) => setAbre(e.target.value)} />}</Campo>
          <Campo rotulo="Fecha em">{(p) => <input {...p} className="entrada" type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />}</Campo>
        </div>
        {erro && (
          <p className="aviso aviso--atencao" role="alert">
            {erro}
          </p>
        )}
        <div className="acoes-form">
          <button type="button" className="botao botao--secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="botao" disabled={atualizar.isPending}>
            Salvar janela
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

function DialogoColeta({ acaoId, jaTem, aoFechar }: { acaoId: string; jaTem: Momento[]; aoFechar: () => void }) {
  const formularios = useConsulta('listarFormularios', { query: { modelo: 'false', limite: 200 } });
  const config = useConsulta('obterConfiguracoes');
  const criar = useMutacao('criarColeta');
  const erros = useErros();
  const [f, setF] = useState({
    formularioId: '',
    momento: (jaTem.includes('pre') && !jaTem.includes('pos') ? 'pos' : 'pre') as Momento,
    abreEm: '',
    fechaEm: '',
    pareia: true,
    limiteRespostas: '',
    consentimentoTexto: '',
    abrirAgora: true,
  });
  const publicados = (formularios.data?.itens ?? []).filter((x) => x.versaoPublicada);

  useEffect(() => {
    if (config.data && !f.consentimentoTexto) setF((a) => ({ ...a, consentimentoTexto: config.data.consentimentoPadrao }));
  }, [config.data, f.consentimentoTexto]);

  function escolherFormulario(id: string) {
    const form = publicados.find((x) => x.id === id);
    setF({ ...f, formularioId: id, momento: form?.momentoPadrao ?? f.momento });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const dados = erros.validar(ColetaCriar, {
      formularioId: f.formularioId,
      momento: f.momento,
      // Sem janela e com "abrir agora", a coleta abre neste instante.
      abreEm: f.abrirAgora && !f.abreEm ? new Date().toISOString() : localParaIso(f.abreEm),
      fechaEm: localParaIso(f.fechaEm),
      pareia: f.pareia,
      limiteRespostas: f.limiteRespostas ? Number(f.limiteRespostas) : null,
      consentimentoTexto: f.consentimentoTexto || undefined,
    });
    if (!dados) return;
    criar.mutate({ params: { id: acaoId }, corpo: dados }, { onSuccess: aoFechar, onError: erros.deErro });
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Nova coleta">
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <Campo rotulo="Formulário" ajuda="Usa a última versão publicada." erro={erros.erro('formularioId')}>
          {(p) => (
            <Seletor
              {...p}
              valor={f.formularioId}
              aoMudar={escolherFormulario}
              placeholder="Escolha um formulário"
              opcoes={publicados.map((x) => ({ valor: x.id, rotulo: `${x.nome} (v${x.versaoPublicada?.numero})` }))}
            />
          )}
        </Campo>
        {formularios.data && publicados.length === 0 && (
          <p className="aviso aviso--neutro">
            Nenhum formulário publicado. <Link to="/formularios">Crie um a partir de um modelo</Link> e publique.
          </p>
        )}
        <div className="form-grade">
          <Campo rotulo="Momento" erro={erros.erro('momento')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.momento}
                aoMudar={(v) => setF({ ...f, momento: v as Momento })}
                opcoes={Momento.options.map((m) => ({ valor: m, rotulo: ROTULO_MOMENTO[m] }))}
              />
            )}
          </Campo>
          <Campo rotulo="Limite de respostas" ajuda="Opcional. Sugestão: lugares + 20%." erro={erros.erro('limiteRespostas')}>
            {(p) => (
              <input {...p} className="entrada" type="number" min={1} value={f.limiteRespostas} onChange={(e) => setF({ ...f, limiteRespostas: e.target.value })} />
            )}
          </Campo>
          <Campo rotulo="Abre em" ajuda="Vazio: abre agora ou manualmente." erro={erros.erro('abreEm')}>
            {(p) => <input {...p} className="entrada" type="datetime-local" value={f.abreEm} onChange={(e) => setF({ ...f, abreEm: e.target.value })} />}
          </Campo>
          <Campo rotulo="Fecha em" erro={erros.erro('fechaEm')}>
            {(p) => <input {...p} className="entrada" type="datetime-local" value={f.fechaEm} onChange={(e) => setF({ ...f, fechaEm: e.target.value })} />}
          </Campo>
        </div>
        {!f.abreEm && (
          <label className="caixa-marcar">
            <input type="checkbox" checked={f.abrirAgora} onChange={(e) => setF({ ...f, abrirAgora: e.target.checked })} />
            Abrir a coleta assim que criar
          </label>
        )}
        <label className="caixa-marcar">
          <input type="checkbox" checked={f.pareia} onChange={(e) => setF({ ...f, pareia: e.target.checked })} />
          Juntar antes e depois pelo aparelho (pareamento)
        </label>
        <Campo rotulo="Termo de consentimento" erro={erros.erro('consentimentoTexto')}>
          {(p) => (
            <textarea {...p} className="entrada" rows={6} value={f.consentimentoTexto} onChange={(e) => setF({ ...f, consentimentoTexto: e.target.value })} />
          )}
        </Campo>
        {erros.geral && (
          <p className="aviso aviso--atencao" role="alert">
            {erros.geral}
          </p>
        )}
        <div className="acoes-form">
          <button type="button" className="botao botao--secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="botao" disabled={criar.isPending}>
            {criar.isPending ? 'Criando…' : 'Criar coleta'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
