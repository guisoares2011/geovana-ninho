import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmpresaCriar, type Empresa } from '@ninho/shared';
import { useConsulta, useMutacao } from '../../lib/consultas.ts';
import { numeroOuNulo, ouNulo, useErros } from '../../lib/formularios.ts';
import { Campo, Dialogo } from '../ui/Basicos.tsx';
import { Seletor } from '../ui/Seletor.tsx';

/** Cadastro ou edição de empresa interagente. */
export function DialogoEmpresa({ empresa, aoFechar }: { empresa?: Empresa; aoFechar: () => void }) {
  const navegar = useNavigate();
  const criar = useMutacao('criarEmpresa');
  const atualizar = useMutacao('atualizarEmpresa');
  const erros = useErros();
  const [f, setF] = useState({
    nome: empresa?.nome ?? '',
    sigla: empresa?.sigla ?? '',
    segmento: empresa?.segmento ?? '',
    cidade: empresa?.cidade ?? '',
    tamanhoTime: empresa?.tamanhoTime?.toString() ?? '',
    modeloTrabalho: empresa?.modeloTrabalho ?? '',
    observacoes: empresa?.observacoes ?? '',
    metricaPrincipal: empresa?.metricaPrincipal ?? 'estresse_agora',
  });
  const metricas = useConsulta('listarMetricas', { query: { limite: 200 } });
  const numericas = (metricas.data?.itens ?? []).filter((m) => m.tipoEscala !== 'categoria');
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const salvando = criar.isPending || atualizar.isPending;

  function enviar(e: FormEvent) {
    e.preventDefault();
    const dados = erros.validar(EmpresaCriar, {
      nome: f.nome,
      sigla: ouNulo(f.sigla),
      segmento: ouNulo(f.segmento),
      cidade: ouNulo(f.cidade),
      tamanhoTime: numeroOuNulo(f.tamanhoTime),
      modeloTrabalho: ouNulo(f.modeloTrabalho),
      observacoes: ouNulo(f.observacoes),
      metricaPrincipal: f.metricaPrincipal || null,
    });
    if (!dados) return;
    if (empresa) {
      atualizar.mutate({ params: { id: empresa.id }, corpo: dados }, { onSuccess: aoFechar, onError: erros.deErro });
    } else {
      criar.mutate(
        { corpo: dados },
        {
          onSuccess: (nova) => {
            aoFechar();
            navegar(`/empresas/${nova.id}`);
          },
          onError: erros.deErro,
        },
      );
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={empresa ? 'Editar empresa' : 'Nova empresa interagente'}>
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <Campo rotulo="Nome" erro={erros.erro('nome')}>
          {(p) => <input {...p} className="entrada" value={f.nome} onChange={mudar('nome')} />}
        </Campo>
        <div className="form-grade">
          <Campo rotulo="Sigla" ajuda="Até 3 letras" erro={erros.erro('sigla')}>
            {(p) => <input {...p} className="entrada" maxLength={3} value={f.sigla} onChange={mudar('sigla')} />}
          </Campo>
          <Campo rotulo="Tamanho do time" erro={erros.erro('tamanhoTime')}>
            {(p) => (
              <input {...p} className="entrada" type="number" min={1} inputMode="numeric" value={f.tamanhoTime} onChange={mudar('tamanhoTime')} />
            )}
          </Campo>
          <Campo rotulo="Segmento" erro={erros.erro('segmento')}>
            {(p) => <input {...p} className="entrada" value={f.segmento} onChange={mudar('segmento')} />}
          </Campo>
          <Campo rotulo="Cidade" erro={erros.erro('cidade')}>
            {(p) => <input {...p} className="entrada" value={f.cidade} onChange={mudar('cidade')} />}
          </Campo>
          <Campo rotulo="Modelo de trabalho" erro={erros.erro('modeloTrabalho')}>
            {(p) => (
              <Seletor
                {...p}
                valor={f.modeloTrabalho}
                aoMudar={(v) => mudar('modeloTrabalho')({ target: { value: v } })}
                opcoes={[
                  { valor: '', rotulo: 'Não informado' },
                  { valor: 'remoto', rotulo: 'Remoto' },
                  { valor: 'presencial', rotulo: 'Presencial' },
                  { valor: 'híbrido', rotulo: 'Híbrido' },
                ]}
              />
            )}
          </Campo>
        </div>
        <Campo
          rotulo="Métrica principal"
          ajuda="A dor que a empresa quer tratar. O panorama da empresa abre nesta métrica."
          erro={erros.erro('metricaPrincipal')}
        >
          {(p) => (
            <Seletor
              {...p}
              valor={f.metricaPrincipal}
              aoMudar={(v) => mudar('metricaPrincipal')({ target: { value: v } })}
              opcoes={
                numericas.length === 0
                  ? [{ valor: f.metricaPrincipal, rotulo: f.metricaPrincipal === 'estresse_agora' ? 'Estresse percebido agora' : f.metricaPrincipal }]
                  : numericas.map((m) => ({ valor: m.chave, rotulo: m.nome }))
              }
            />
          )}
        </Campo>
        <Campo rotulo="Observações" erro={erros.erro('observacoes')}>
          {(p) => <textarea {...p} className="entrada" value={f.observacoes} onChange={mudar('observacoes')} />}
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
            {salvando ? 'Salvando…' : empresa ? 'Salvar' : 'Cadastrar empresa'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
