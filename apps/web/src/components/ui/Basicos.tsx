import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { StatusColeta } from '@ninho/shared';
import { mensagemDeErro } from '../../lib/api.ts';
import { ROTULO_STATUS_COLETA, mensagemProtegido } from '../../lib/formato.ts';
import { IconeCadeado } from './Icones.tsx';

export function Cartao({
  titulo,
  acoes,
  children,
  className,
  n,
}: {
  titulo?: ReactNode;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Tamanho da amostra mostrado no cartão (spec 06: o n aparece em todo cartão). */
  n?: number | null;
}) {
  return (
    <section className={`cartao ${className ?? ''}`}>
      {(titulo || acoes || n !== undefined) && (
        <div className="cartao__cabecalho">
          <div>
            {titulo && <h2 className="cartao__titulo">{titulo}</h2>}
            {n !== undefined && <span className="selo-n">{n === null ? 'n protegido' : `n = ${n}`}</span>}
          </div>
          {acoes}
        </div>
      )}
      {children}
    </section>
  );
}

export function ResultadoProtegido({ minimo = 5, texto }: { minimo?: number; texto?: string }) {
  return (
    <div className="protegido" role="note">
      <IconeCadeado />
      <span>{texto ?? mensagemProtegido(minimo)}</span>
    </div>
  );
}

export function SeloStatus({ status }: { status: StatusColeta }) {
  return <span className={`selo selo--${status}`}>{ROTULO_STATUS_COLETA[status]}</span>;
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <p className="carregando" role="status">
      {texto}
    </p>
  );
}

export function CaixaErro({ erro, aoTentar }: { erro: unknown; aoTentar?: () => void }) {
  return (
    <div className="aviso aviso--atencao linha" role="alert">
      <span>{mensagemDeErro(erro)}</span>
      {aoTentar && (
        <button type="button" className="botao botao--secundario botao--pequeno" onClick={aoTentar}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Cabecalho({ eyebrow, titulo, acoes }: { eyebrow?: ReactNode; titulo: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="cabecalho">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="cabecalho__titulo">{titulo}</h1>
      </div>
      {acoes && <div className="linha">{acoes}</div>}
    </header>
  );
}

export function Campo({
  rotulo,
  ajuda,
  erro,
  children,
}: {
  rotulo: string;
  ajuda?: string;
  erro?: string | undefined;
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode;
}) {
  const id = useId();
  const idAjuda = `${id}-ajuda`;
  const idErro = `${id}-erro`;
  const descritores = [ajuda ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={id}>
        {rotulo}
      </label>
      {children({ id, 'aria-describedby': descritores, 'aria-invalid': erro ? true : undefined })}
      {ajuda && (
        <span className="campo__ajuda" id={idAjuda}>
          {ajuda}
        </span>
      )}
      {erro && (
        <span className="campo__erro" id={idErro}>
          {erro}
        </span>
      )}
    </div>
  );
}

/** Diálogo modal nativo. Em ambientes sem `showModal` (testes), usa o atributo `open`. */
export function Dialogo({
  aberto,
  aoFechar,
  titulo,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (aberto && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!aberto && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      className="dialogo"
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
    >
      {aberto && (
        <div className="dialogo__corpo">
          <h2 id={idTitulo} className="cartao__titulo">
            {titulo}
          </h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Erros de campo vindos da api (`campos`) ou do Zod no front. */
export function erroDoCampo(campos: Record<string, string[]> | undefined, nome: string): string | undefined {
  return campos?.[nome]?.[0];
}
