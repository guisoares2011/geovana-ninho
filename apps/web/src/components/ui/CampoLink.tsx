import { useEffect, useRef, useState } from 'react';
import { IconeCheck, IconeLink } from './Icones.tsx';

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // cai no método antigo
  }
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** Campo de link da coleta: URL com reticências e botão Copiar que vira Copiado (spec 08). */
export function CampoLink({ url, rotulo = 'Link da coleta' }: { url: string; rotulo?: string }) {
  const [copiado, setCopiado] = useState(false);
  const temporizador = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(temporizador.current), []);

  async function copiar() {
    const ok = await copiarTexto(url);
    if (!ok) return;
    setCopiado(true);
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <div className="campo-link" role="group" aria-label={rotulo}>
      <span className="campo-link__icone">
        <IconeLink />
      </span>
      <span className="campo-link__url" title={url}>
        <span>{url}</span>
      </span>
      <button type="button" className="campo-link__botao" data-copiado={copiado} onClick={copiar}>
        {copiado ? (
          <>
            <IconeCheck width={18} height={18} /> Copiado
          </>
        ) : (
          'Copiar'
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {copiado ? 'Link copiado' : ''}
      </span>
    </div>
  );
}
