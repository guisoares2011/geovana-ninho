import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AcaoCriar, FormatoAcao, TipoAcao, type Acao } from '@ninho/shared';
import { useMutacao } from '../../lib/consultas.ts';
import { numeroOuNulo, ouNulo, useErros } from '../../lib/formularios.ts';
import { ROTULO_FORMATO, ROTULO_TIPO_ACAO, isoParaLocal, localParaIso } from '../../lib/formato.ts';
import { Campo, Dialogo } from '../ui/Basicos.tsx';
import { Seletor } from '../ui/Seletor.tsx';

export function DialogoAcao({ programaId, acao, aoFechar }: { programaId: string; acao?: Acao; aoFechar: () => void }) {
  const navegar = useNavigate();
  const criar = useMutacao('criarAcao');
  const atualizar = useMutacao('atualizarAcao');
  const erros = useErros();
  const [f, setF] = useState({
    nome: acao?.nome ?? '',
    tipo: acao?.tipo ?? 'encontro',
    formato: acao?.formato ?? 'online',
    inicio: isoParaLocal(acao?.inicio),
    duracaoMin: acao?.duracaoMin?.toString() ?? '',
    lugares: acao?.lugares?.toString() ?? '',
    local: acao?.local ?? '',
    tema: acao?.tema ?? '',
    ordem: acao?.ordem?.toString() ?? '',
  });
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const salvando = criar.isPending || atualizar.isPending;

  function enviar(e: FormEvent) {
    e.preventDefault();
    const dados = erros.validar(AcaoCriar, {
      nome: f.nome,
      tipo: f.tipo,
      formato: f.formato,
      inicio: localParaIso(f.inicio),
      duracaoMin: numeroOuNulo(f.duracaoMin),
      lugares: f.lugares === '' ? undefined : Number(f.lugares),
      local: ouNulo(f.local),
      tema: ouNulo(f.tema),
      ordem: f.ordem === '' ? undefined : Number(f.ordem),
    });
    if (!dados) return;
    if (acao) {
      atualizar.mutate({ params: { id: acao.id }, corpo: dados }, { onSuccess: aoFechar, onError: erros.deErro });
    } else {
      criar.mutate(
        { params: { id: programaId }, corpo: dados },
        {
          onSuccess: (nova) => {
            aoFechar();
            navegar(`/acoes/${nova.id}`);
          },
          onError: erros.deErro,
        },
      );
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={acao ? 'Editar ação' : 'Nova ação'}>
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <Campo rotulo="Nome" ajuda="Como você chama a ação, por exemplo Encontro Nutrir ou Vivência Integração." erro={erros.erro('nome')}>
          {(p) => <input {...p} className="entrada" value={f.nome} onChange={mudar('nome')} />}
        </Campo>
        <div className="form-grade">
          <Campo rotulo="Tipo" erro={erros.erro('tipo')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.tipo}
                aoMudar={(v) => mudar('tipo')({ target: { value: v } })}
                opcoes={TipoAcao.options.map((t) => ({ valor: t, rotulo: ROTULO_TIPO_ACAO[t] }))}
              />
            )}
          </Campo>
          <Campo rotulo="Formato" erro={erros.erro('formato')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.formato}
                aoMudar={(v) => mudar('formato')({ target: { value: v } })}
                opcoes={FormatoAcao.options.map((t) => ({ valor: t, rotulo: ROTULO_FORMATO[t] }))}
              />
            )}
          </Campo>
          <Campo rotulo="Data e hora" ajuda="Horário de Brasília. Vazio = a definir." erro={erros.erro('inicio')}>
            {(p) => <input {...p} className="entrada" type="datetime-local" value={f.inicio} onChange={mudar('inicio')} />}
          </Campo>
          <Campo rotulo="Duração (min)" erro={erros.erro('duracaoMin')}>
            {(p) => <input {...p} className="entrada" type="number" min={1} value={f.duracaoMin} onChange={mudar('duracaoMin')} />}
          </Campo>
          <Campo rotulo="Lugares" ajuda="Capacidade combinada, não presença." erro={erros.erro('lugares')}>
            {(p) => <input {...p} className="entrada" type="number" min={1} value={f.lugares} onChange={mudar('lugares')} />}
          </Campo>
          <Campo rotulo="Ordem no programa" erro={erros.erro('ordem')}>
            {(p) => <input {...p} className="entrada" type="number" value={f.ordem} onChange={mudar('ordem')} />}
          </Campo>
        </div>
        <div className="form-grade">
          <Campo rotulo="Local" erro={erros.erro('local')}>
            {(p) => <input {...p} className="entrada" value={f.local} onChange={mudar('local')} />}
          </Campo>
          <Campo rotulo="Tema" erro={erros.erro('tema')}>
            {(p) => <input {...p} className="entrada" value={f.tema} onChange={mudar('tema')} />}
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
            {salvando ? 'Salvando…' : acao ? 'Salvar' : 'Criar ação'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
