import { useState, type FormEvent } from 'react';
import { ESCALA_PADRAO, MetricaAtualizar, MetricaCriar, Sentido, TipoEscala, type Metrica, type Opcao } from '@ninho/shared';
import { useConsulta, useMutacao } from '../lib/consultas.ts';
import { ouNulo, useErros } from '../lib/formularios.ts';
import { ROTULO_SENTIDO, ROTULO_TIPO_ESCALA, numero } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Campo, Carregando, Dialogo } from '../components/ui/Basicos.tsx';
import { Seletor } from '../components/ui/Seletor.tsx';
import { IconeCadeado, IconeMais } from '../components/ui/Icones.tsx';

export default function Metricas() {
  const [dominio, setDominio] = useState('');
  const consulta = useConsulta('listarMetricas', { query: { dominio: dominio || undefined, limite: 200 } });
  const todas = useConsulta('listarMetricas', { query: { limite: 200 } });
  const [dialogo, setDialogo] = useState<{ metrica?: Metrica } | null>(null);
  const dominios = [...new Set((todas.data?.itens ?? []).map((m) => m.dominio))].sort();

  return (
    <>
      <Cabecalho
        eyebrow="Coleta"
        titulo="Métricas"
        acoes={
          <button type="button" className="botao" onClick={() => setDialogo({})}>
            <IconeMais /> Nova métrica
          </button>
        }
      />
      <p className="apoio">
        Cada pergunta ligada a uma métrica herda a escala e o sentido dela. Métrica já respondida fica travada: para mudar escala ou sentido,
        crie outra.
      </p>
      <div className="filtros">
        <label className="campo">
          <span className="campo__rotulo">Domínio</span>
          <Seletor
            valor={dominio}
            aoMudar={setDominio}
            opcoes={[{ valor: '', rotulo: 'Todos' }, ...dominios.map((d) => ({ valor: d, rotulo: d }))]}
          />
        </label>
      </div>
      {consulta.isPending && <Carregando />}
      {consulta.isError && <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <div className="tabela-cartao">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Métrica</th>
                <th scope="col">Escala</th>
                <th scope="col">Sentido</th>
                <th scope="col">Domínio</th>
                <th scope="col">Usada em</th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.nome}</strong>
                    <br />
                    <code className="apoio" style={{ fontSize: 12 }}>
                      {m.chave}
                    </code>
                  </td>
                  <td>
                    {ROTULO_TIPO_ESCALA[m.tipoEscala]}
                    {m.minimo !== null && m.maximo !== null && m.tipoEscala === 'numero' ? ` (${numero(m.minimo)}–${numero(m.maximo)})` : ''}
                  </td>
                  <td>{ROTULO_SENTIDO[m.sentido]}</td>
                  <td>{m.dominio}</td>
                  <td>
                    <span className="linha" style={{ gap: 6 }}>
                      {m.usadaEm} {m.usadaEm === 1 ? 'pergunta' : 'perguntas'}
                      {m.travada && (
                        <span className="selo selo--livre" title="Já tem respostas: escala e sentido não mudam">
                          <IconeCadeado width={14} height={14} /> Travada
                        </span>
                      )}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setDialogo({ metrica: m })}>
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialogo && <DialogoMetrica metrica={dialogo.metrica} aoFechar={() => setDialogo(null)} />}
    </>
  );
}

function DialogoMetrica({ metrica, aoFechar }: { metrica?: Metrica; aoFechar: () => void }) {
  const criar = useMutacao('criarMetrica');
  const atualizar = useMutacao('atualizarMetrica');
  const erros = useErros();
  const travada = metrica?.travada ?? false;
  const [f, setF] = useState({
    chave: metrica?.chave ?? '',
    nome: metrica?.nome ?? '',
    descricao: metrica?.descricao ?? '',
    tipoEscala: metrica?.tipoEscala ?? ('escala_0_10' as TipoEscala),
    minimo: metrica?.minimo?.toString() ?? '',
    maximo: metrica?.maximo?.toString() ?? '',
    sentido: metrica?.sentido ?? ('maior_melhor' as Sentido),
    unidade: metrica?.unidade ?? '',
    dominio: metrica?.dominio ?? '',
    opcoes: (metrica?.opcoes ?? []).map((o) => o.rotulo).join('\n'),
  });
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const salvando = criar.isPending || atualizar.isPending;
  const escalaLivre = f.tipoEscala === 'numero';

  function opcoesDeTexto(): Opcao[] | null {
    if (f.tipoEscala !== 'categoria') return null;
    const anteriores = new Map((metrica?.opcoes ?? []).map((o) => [o.rotulo, o.valor]));
    const usados = new Set<string>();
    return f.opcoes
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((rotulo) => {
        let valor =
          anteriores.get(rotulo) ??
          (rotulo
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'opcao');
        const base = valor;
        let i = 2;
        while (usados.has(valor)) valor = `${base}_${i++}`;
        usados.add(valor);
        return { valor, rotulo };
      });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const padrao = ESCALA_PADRAO[f.tipoEscala];
    const comum = {
      nome: f.nome,
      descricao: ouNulo(f.descricao),
      unidade: ouNulo(f.unidade),
      dominio: f.dominio.trim(),
    };
    const escala = {
      tipoEscala: f.tipoEscala,
      sentido: f.sentido,
      minimo: escalaLivre ? (f.minimo === '' ? null : Number(f.minimo)) : padrao.minimo,
      maximo: escalaLivre ? (f.maximo === '' ? null : Number(f.maximo)) : padrao.maximo,
      opcoes: opcoesDeTexto(),
    };
    if (metrica) {
      const dados = erros.validar(MetricaAtualizar, travada ? comum : { ...comum, ...escala });
      if (!dados) return;
      atualizar.mutate({ params: { id: metrica.id }, corpo: dados }, { onSuccess: aoFechar, onError: erros.deErro });
    } else {
      const dados = erros.validar(MetricaCriar, { chave: f.chave.trim(), ...comum, ...escala });
      if (!dados) return;
      criar.mutate({ corpo: dados }, { onSuccess: aoFechar, onError: erros.deErro });
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={metrica ? 'Editar métrica' : 'Nova métrica'}>
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        {travada && (
          <p className="aviso aviso--neutro">
            Esta métrica já tem respostas. Escala e sentido não mudam; para medir de outro jeito, crie uma métrica nova.
          </p>
        )}
        <div className="form-grade">
          <Campo rotulo="Nome" erro={erros.erro('nome')}>
            {(p) => <input {...p} className="entrada" value={f.nome} onChange={mudar('nome')} />}
          </Campo>
          <Campo rotulo="Chave" ajuda="Não muda depois de criada." erro={erros.erro('chave')}>
            {(p) => <input {...p} className="entrada" value={f.chave} disabled={Boolean(metrica)} placeholder="estresse_agora" onChange={mudar('chave')} />}
          </Campo>
          <Campo rotulo="Domínio" ajuda="estresse, sono, foco, energia…" erro={erros.erro('dominio')}>
            {(p) => <input {...p} className="entrada" value={f.dominio} onChange={mudar('dominio')} />}
          </Campo>
          <Campo rotulo="Unidade (opcional)" erro={erros.erro('unidade')}>
            {(p) => <input {...p} className="entrada" value={f.unidade} onChange={mudar('unidade')} />}
          </Campo>
          <Campo rotulo="Escala" erro={erros.erro('tipoEscala')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.tipoEscala}
                disabled={travada}
                aoMudar={(v) => mudar('tipoEscala')({ target: { value: v } })}
                opcoes={TipoEscala.options.map((t) => ({ valor: t, rotulo: ROTULO_TIPO_ESCALA[t] }))}
              />
            )}
          </Campo>
          <Campo rotulo="Sentido" erro={erros.erro('sentido')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.sentido}
                disabled={travada}
                aoMudar={(v) => mudar('sentido')({ target: { value: v } })}
                opcoes={Sentido.options.map((s) => ({ valor: s, rotulo: ROTULO_SENTIDO[s] }))}
              />
            )}
          </Campo>
          {escalaLivre && (
            <>
              <Campo rotulo="Mínimo" erro={erros.erro('minimo')}>
                {(p) => <input {...p} className="entrada" type="number" value={f.minimo} disabled={travada} onChange={mudar('minimo')} />}
              </Campo>
              <Campo rotulo="Máximo" erro={erros.erro('maximo')}>
                {(p) => <input {...p} className="entrada" type="number" value={f.maximo} disabled={travada} onChange={mudar('maximo')} />}
              </Campo>
            </>
          )}
        </div>
        {f.tipoEscala === 'categoria' && (
          <Campo rotulo="Opções" ajuda="Uma por linha." erro={erros.erro('opcoes')}>
            {(p) => <textarea {...p} className="entrada" rows={5} value={f.opcoes} disabled={travada} onChange={mudar('opcoes')} />}
          </Campo>
        )}
        <Campo rotulo="Descrição" erro={erros.erro('descricao')}>
          {(p) => <textarea {...p} className="entrada" value={f.descricao} onChange={mudar('descricao')} />}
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
          <button type="submit" className="botao" disabled={salvando}>
            {salvando ? 'Salvando…' : metrica ? 'Salvar' : 'Criar métrica'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
