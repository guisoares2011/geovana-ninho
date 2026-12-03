import { useEffect, useState, type FormEvent } from 'react';
import { ConfiguracoesSalvar, MINIMO_RESPOSTAS, type Configuracoes as Config } from '@ninho/shared';
import { mensagemDeErro } from '../lib/api.ts';
import { useConsulta, useMutacao } from '../lib/consultas.ts';
import { useErros } from '../lib/formularios.ts';
import { Cabecalho, CaixaErro, Campo, Carregando, Cartao } from '../components/ui/Basicos.tsx';
import { CampoLink } from '../components/ui/CampoLink.tsx';

export default function Configuracoes() {
  const consulta = useConsulta('obterConfiguracoes');
  return (
    <>
      <Cabecalho eyebrow="Painel" titulo="Configurações" />
      {consulta.isPending && <Carregando />}
      {consulta.isError && <CaixaErro erro={consulta.error} aoTentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <>
          <Gerais config={consulta.data} />
          <Minimos config={consulta.data} />
        </>
      )}
      <ConectarClaude />
    </>
  );
}

function Gerais({ config }: { config: Config }) {
  const salvar = useMutacao('salvarConfiguracoes');
  const erros = useErros();
  const [consentimento, setConsentimento] = useState(config.consentimentoPadrao);
  const [retencao, setRetencao] = useState(String(config.retencaoMeses));
  const [salvo, setSalvo] = useState(false);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvo(false);
    const dados = erros.validar(ConfiguracoesSalvar, { consentimentoPadrao: consentimento, retencaoMeses: Number(retencao) });
    if (!dados) return;
    salvar.mutate({ corpo: dados }, { onSuccess: () => setSalvo(true), onError: erros.deErro });
  }

  return (
    <Cartao titulo="Termo e retenção">
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <Campo
          rotulo="Termo de consentimento padrão"
          ajuda="Aparece antes da primeira pergunta. Cada coleta pode ter o próprio termo."
          erro={erros.erro('consentimentoPadrao')}
        >
          {(p) => <textarea {...p} className="entrada" rows={6} value={consentimento} onChange={(e) => setConsentimento(e.target.value)} />}
        </Campo>
        <Campo
          rotulo="Retenção das respostas (meses)"
          ajuda="Depois do prazo, as respostas brutas são apagadas e ficam só os números agregados."
          erro={erros.erro('retencaoMeses')}
        >
          {(p) => <input {...p} className="entrada" type="number" min={1} max={120} style={{ maxWidth: 160 }} value={retencao} onChange={(e) => setRetencao(e.target.value)} />}
        </Campo>
        {erros.geral && (
          <p className="aviso aviso--atencao" role="alert">
            {erros.geral}
          </p>
        )}
        {salvo && (
          <p className="aviso" role="status">
            Configurações salvas.
          </p>
        )}
        <div className="acoes-form">
          <button type="submit" className="botao" disabled={salvar.isPending}>
            Salvar
          </button>
        </div>
      </form>
    </Cartao>
  );
}

function Minimos({ config }: { config: Config }) {
  return (
    <Cartao titulo="Mínimo de respostas por programa">
      <p className="apoio" style={{ fontSize: 14 }}>
        Nenhum resultado aparece com menos respostas que o mínimo do programa. O mínimo nunca fica abaixo de {MINIMO_RESPOSTAS}.
      </p>
      {config.programas.length === 0 ? (
        <p className="vazio">Nenhum programa cadastrado.</p>
      ) : (
        <ul className="lista-simples">
          {config.programas.map((p) => (
            <LinhaMinimo key={p.id} programa={p} />
          ))}
        </ul>
      )}
    </Cartao>
  );
}

function LinhaMinimo({ programa }: { programa: Config['programas'][number] }) {
  const atualizar = useMutacao('atualizarPrograma');
  const [valor, setValor] = useState(String(programa.minimoRespostas));
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => setValor(String(programa.minimoRespostas)), [programa.minimoRespostas]);

  function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    const n = Number(valor);
    if (!Number.isInteger(n) || n < MINIMO_RESPOSTAS) {
      setErro(`O mínimo nunca fica abaixo de ${MINIMO_RESPOSTAS}.`);
      return;
    }
    atualizar.mutate(
      { params: { id: programa.id }, corpo: { minimoRespostas: n } },
      { onSuccess: () => setSalvo(true), onError: (x) => setErro(mensagemDeErro(x)) },
    );
  }

  return (
    <li>
      <span>
        <strong>{programa.nome}</strong>
        <br />
        <span className="apoio" style={{ fontSize: 13 }}>
          {programa.empresaNome}
        </span>
      </span>
      <form className="linha" onSubmit={salvar}>
        <label className="sr-only" htmlFor={`minimo-${programa.id}`}>
          Mínimo de respostas de {programa.nome}
        </label>
        <input
          id={`minimo-${programa.id}`}
          className="entrada"
          type="number"
          min={MINIMO_RESPOSTAS}
          style={{ width: 90 }}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        <button type="submit" className="botao botao--secundario botao--pequeno" disabled={atualizar.isPending || valor === String(programa.minimoRespostas)}>
          Salvar
        </button>
        {erro && <span className="campo__erro">{erro}</span>}
        {salvo && <span className="selo">Salvo</span>}
      </form>
    </li>
  );
}

/** MCP do Ninho: OAuth 2.1 do Supabase Auth com registro dinâmico de cliente (padrão do Sabiá). */
function ConectarClaude() {
  const endereco = import.meta.env.VITE_MCP_URL || `${window.location.origin}/api/mcp`;
  return (
    <Cartao titulo="Conectar o Claude">
      <p className="apoio" style={{ fontSize: 14 }}>
        Pelo conector do Ninho, o Claude lê os dados agregados das empresas interagentes para escrever os relatórios. É somente leitura e
        nunca mostra respostas individuais.
      </p>
      <div className="campo">
        <span className="campo__rotulo">Endereço do conector</span>
        <CampoLink url={endereco} rotulo="Endereço do conector" />
      </div>
      <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <li>No claude.ai, abra Settings e depois Connectors.</li>
        <li>Clique em Add custom connector e cole o endereço acima.</li>
        <li>Clique em Connect. O Ninho abre a tela de permissão: confira a conta e clique em Permitir.</li>
      </ol>
      <p className="apoio" style={{ fontSize: 14 }}>
        Para tirar o acesso, remova o conector do Ninho em Settings › Connectors no Claude.
      </p>
    </Cartao>
  );
}
