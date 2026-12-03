import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FormularioCriar, Momento, type FormularioItem } from '@ninho/shared';
import { useConsulta, useMutacao } from '../lib/consultas.ts';
import { ouNulo, useErros } from '../lib/formularios.ts';
import { ROTULO_MOMENTO, dia } from '../lib/formato.ts';
import { Cabecalho, CaixaErro, Campo, Carregando, Cartao, Dialogo } from '../components/ui/Basicos.tsx';
import { Seletor } from '../components/ui/Seletor.tsx';
import { IconeMais } from '../components/ui/Icones.tsx';

export default function Formularios() {
  const meus = useConsulta('listarFormularios', { query: { modelo: 'false', limite: 200 } });
  const modelos = useConsulta('listarFormularios', { query: { modelo: 'true', limite: 200 } });
  const [criando, setCriando] = useState<{ aPartirDe?: FormularioItem } | null>(null);

  return (
    <>
      <Cabecalho
        eyebrow="Coleta"
        titulo="Formulários"
        acoes={
          <button type="button" className="botao" onClick={() => setCriando({})}>
            <IconeMais /> Novo formulário
          </button>
        }
      />
      <Cartao titulo="Modelos prontos">
        {modelos.isPending && <Carregando />}
        {modelos.isError && <CaixaErro erro={modelos.error} />}
        {modelos.data && (
          <div className="grade">
            {modelos.data.itens.map((m) => (
              <div key={m.id} className="cartao" style={{ background: 'var(--creme)', padding: 18, gap: 10 }}>
                <p style={{ fontWeight: 700, color: 'var(--petroleo)' }}>{m.nome}</p>
                <p className="apoio" style={{ fontSize: 13 }}>
                  {m.momentoPadrao ? ROTULO_MOMENTO[m.momentoPadrao] : 'Qualquer momento'} · {m.versaoPublicada?.perguntas ?? 0} perguntas
                </p>
                {m.descricao && <p style={{ fontSize: 14 }}>{m.descricao}</p>}
                <div className="linha">
                  <button type="button" className="botao botao--pequeno" onClick={() => setCriando({ aPartirDe: m })}>
                    Usar modelo
                  </button>
                  <Link className="botao botao--texto botao--pequeno" to={`/formularios/${m.id}`}>
                    Ver perguntas
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Cartao>

      <h2 className="cartao__titulo">Meus formulários</h2>
      {meus.isPending && <Carregando />}
      {meus.isError && <CaixaErro erro={meus.error} aoTentar={() => void meus.refetch()} />}
      {meus.data && (
        <div className="tabela-cartao">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Formulário</th>
                <th scope="col">Momento</th>
                <th scope="col">Versão publicada</th>
                <th scope="col">Rascunho</th>
                <th scope="col">Atualizado</th>
              </tr>
            </thead>
            <tbody>
              {meus.data.itens.length === 0 && (
                <tr>
                  <td colSpan={5} className="vazio">
                    Nenhum formulário ainda. Comece por um modelo.
                  </td>
                </tr>
              )}
              {meus.data.itens.map((f) => (
                <tr key={f.id}>
                  <td>
                    <Link to={`/formularios/${f.id}`}>{f.nome}</Link>
                  </td>
                  <td>{f.momentoPadrao ? ROTULO_MOMENTO[f.momentoPadrao] : '—'}</td>
                  <td>{f.versaoPublicada ? `v${f.versaoPublicada.numero} · ${f.versaoPublicada.perguntas} perguntas` : 'Não publicado'}</td>
                  <td>{f.temRascunho ? <span className="selo selo--atencao">Com alterações</span> : '—'}</td>
                  <td>{dia(f.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {criando && <DialogoFormulario aPartirDe={criando.aPartirDe} modelos={modelos.data?.itens ?? []} aoFechar={() => setCriando(null)} />}
    </>
  );
}

function DialogoFormulario({
  aPartirDe,
  modelos,
  aoFechar,
}: {
  aPartirDe?: FormularioItem;
  modelos: FormularioItem[];
  aoFechar: () => void;
}) {
  const navegar = useNavigate();
  const criar = useMutacao('criarFormulario');
  const erros = useErros();
  const [f, setF] = useState({
    nome: aPartirDe ? `${aPartirDe.nome}` : '',
    descricao: aPartirDe?.descricao ?? '',
    momentoPadrao: aPartirDe?.momentoPadrao ?? '',
    aPartirDe: aPartirDe?.id ?? '',
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const dados = erros.validar(FormularioCriar, {
      nome: f.nome,
      descricao: ouNulo(f.descricao),
      momentoPadrao: f.momentoPadrao || null,
      aPartirDe: f.aPartirDe || undefined,
    });
    if (!dados) return;
    criar.mutate(
      { corpo: dados },
      {
        onSuccess: (novo) => {
          aoFechar();
          navegar(`/formularios/${novo.id}`);
        },
        onError: erros.deErro,
      },
    );
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Novo formulário">
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <Campo rotulo="A partir de" ajuda="Copia as perguntas do modelo. Você pode ajustar antes de publicar.">
          {(p) => (
            <Seletor
              {...p}
              valor={f.aPartirDe}
              aoMudar={(v) => {
                const m = modelos.find((x) => x.id === v);
                setF({ ...f, aPartirDe: v, nome: f.nome || m?.nome || '', momentoPadrao: m?.momentoPadrao ?? f.momentoPadrao });
              }}
              opcoes={[{ valor: '', rotulo: 'Em branco' }, ...modelos.map((m) => ({ valor: m.id, rotulo: m.nome }))]}
            />
          )}
        </Campo>
        <Campo rotulo="Nome" ajuda="Por exemplo: Fechamento Hexagon." erro={erros.erro('nome')}>
          {(p) => <input {...p} className="entrada" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}
        </Campo>
        <Campo rotulo="Momento padrão" erro={erros.erro('momentoPadrao')}>
          {(p) => (
            <Seletor
              {...p}
              valor={f.momentoPadrao}
              aoMudar={(v) => setF({ ...f, momentoPadrao: v })}
              opcoes={[{ valor: '', rotulo: 'Qualquer' }, ...Momento.options.map((m) => ({ valor: m, rotulo: ROTULO_MOMENTO[m] }))]}
            />
          )}
        </Campo>
        <Campo rotulo="Descrição" erro={erros.erro('descricao')}>
          {(p) => <textarea {...p} className="entrada" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />}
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
            {criar.isPending ? 'Criando…' : 'Criar formulário'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
