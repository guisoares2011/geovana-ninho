import { useState, type FormEvent } from 'react';
import { MINIMO_RESPOSTAS, ProgramaCriar, StatusPrograma, type Programa } from '@ninho/shared';
import { useMutacao } from '../../lib/consultas.ts';
import { ouNulo, useErros } from '../../lib/formularios.ts';
import { ROTULO_STATUS_PROGRAMA } from '../../lib/formato.ts';
import { Campo, Dialogo } from '../ui/Basicos.tsx';
import { Seletor } from '../ui/Seletor.tsx';

export function DialogoPrograma({
  empresaId,
  programa,
  aoFechar,
  aoCriar,
}: {
  empresaId: string;
  programa?: Programa;
  aoFechar: () => void;
  aoCriar?: (p: Programa) => void;
}) {
  const criar = useMutacao('criarPrograma');
  const atualizar = useMutacao('atualizarPrograma');
  const erros = useErros();
  const [f, setF] = useState({
    nome: programa?.nome ?? '',
    objetivo: programa?.objetivo ?? '',
    inicio: programa?.inicio ?? '',
    fim: programa?.fim ?? '',
    status: programa?.status ?? 'rascunho',
    minimoRespostas: String(programa?.minimoRespostas ?? MINIMO_RESPOSTAS),
  });
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const salvando = criar.isPending || atualizar.isPending;

  function enviar(e: FormEvent) {
    e.preventDefault();
    const dados = erros.validar(ProgramaCriar, {
      nome: f.nome,
      objetivo: ouNulo(f.objetivo),
      inicio: ouNulo(f.inicio),
      fim: ouNulo(f.fim),
      status: f.status,
      minimoRespostas: Number(f.minimoRespostas),
    });
    if (!dados) return;
    if (programa) {
      atualizar.mutate({ params: { id: programa.id }, corpo: dados }, { onSuccess: aoFechar, onError: erros.deErro });
    } else {
      criar.mutate(
        { params: { id: empresaId }, corpo: dados },
        {
          onSuccess: (novo) => {
            aoCriar?.(novo);
            aoFechar();
          },
          onError: erros.deErro,
        },
      );
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={programa ? 'Editar programa' : 'Novo programa'}>
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <Campo rotulo="Nome" ajuda="Ação pontual também é um programa, com uma ação só." erro={erros.erro('nome')}>
          {(p) => <input {...p} className="entrada" value={f.nome} onChange={mudar('nome')} />}
        </Campo>
        <Campo rotulo="Objetivo" erro={erros.erro('objetivo')}>
          {(p) => <textarea {...p} className="entrada" value={f.objetivo} onChange={mudar('objetivo')} />}
        </Campo>
        <div className="form-grade">
          <Campo rotulo="Início" erro={erros.erro('inicio')}>
            {(p) => <input {...p} className="entrada" type="date" value={f.inicio} onChange={mudar('inicio')} />}
          </Campo>
          <Campo rotulo="Fim" erro={erros.erro('fim')}>
            {(p) => <input {...p} className="entrada" type="date" value={f.fim} onChange={mudar('fim')} />}
          </Campo>
          <Campo rotulo="Status" erro={erros.erro('status')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.status}
                aoMudar={(v) => mudar('status')({ target: { value: v } })}
                opcoes={StatusPrograma.options.map((s) => ({ valor: s, rotulo: ROTULO_STATUS_PROGRAMA[s] }))}
              />
            )}
          </Campo>
          <Campo rotulo="Mínimo de respostas" ajuda="Nunca abaixo de 5." erro={erros.erro('minimoRespostas')}>
            {(p) => (
              <input
                {...p}
                className="entrada"
                type="number"
                min={MINIMO_RESPOSTAS}
                inputMode="numeric"
                value={f.minimoRespostas}
                onChange={mudar('minimoRespostas')}
              />
            )}
          </Campo>
        </div>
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
            {salvando ? 'Salvando…' : programa ? 'Salvar' : 'Criar programa'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
