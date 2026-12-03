import { useState } from 'react';
import { chamarApi, mensagemDeErro } from '../lib/api.ts';
import { copiarTextoQueVaiChegar } from '../lib/copiar.ts';
import { IconeCheck } from './ui/Icones.tsx';

/**
 * "Copiar pedido de relatório" (spec 06): texto para colar no Claude, com os ids certos.
 * Se o navegador recusar a cópia, o texto aparece selecionável para copiar à mão.
 */
export function BotaoPedidoRelatorio({ programaId, acaoId }: { programaId: string; acaoId?: string }) {
  const [estado, setEstado] = useState<'parado' | 'copiando' | 'copiado' | 'manual' | 'erro'>('parado');
  const [erro, setErro] = useState<string | null>(null);
  const [textoManual, setTextoManual] = useState<string | null>(null);

  async function copiar() {
    setEstado('copiando');
    setErro(null);
    setTextoManual(null);
    // Sem await antes da cópia: ela precisa começar dentro do clique.
    const pedido = chamarApi('pedidoRelatorio', { query: { programaId, acaoId } }).then((r) => r.texto);
    try {
      await copiarTextoQueVaiChegar(pedido);
      setEstado('copiado');
      window.setTimeout(() => setEstado('parado'), 2500);
    } catch {
      try {
        setTextoManual(await pedido);
        setEstado('manual');
      } catch (e) {
        setErro(mensagemDeErro(e));
        setEstado('erro');
      }
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, maxWidth: '100%' }}>
      <div className="linha">
        <button type="button" className="botao botao--petroleo" onClick={() => void copiar()} disabled={estado === 'copiando'}>
          {estado === 'copiado' ? (
            <>
              <IconeCheck /> Pedido copiado
            </>
          ) : (
            'Copiar pedido de relatório'
          )}
        </button>
        <span className="sr-only" aria-live="polite">
          {estado === 'copiado' ? 'Pedido de relatório copiado. Cole no Claude.' : ''}
        </span>
        {erro && (
          <span className="campo__erro" role="alert">
            {erro}
          </span>
        )}
      </div>
      {estado === 'manual' && textoManual && (
        <div className="campo" style={{ width: 'min(560px, 100%)' }}>
          <label className="campo__rotulo" htmlFor="pedido-relatorio-texto">
            O navegador não deixou copiar sozinho. Selecione o texto e copie.
          </label>
          <textarea
            id="pedido-relatorio-texto"
            className="entrada"
            readOnly
            rows={4}
            value={textoManual}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}
    </div>
  );
}
