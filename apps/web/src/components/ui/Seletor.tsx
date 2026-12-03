import * as SelectPrimitive from '@radix-ui/react-select';
import { type CSSProperties, useState } from 'react';
import { IconeCheck, IconeSetaBaixo, IconeSetaCima } from './Icones.tsx';

/**
 * Select no visual do Sabiá (Radix Select, como o `components/ui/select.tsx` de lá), em CSS do Ninho.
 * O Radix não aceita item com valor vazio; "" vira um valor interno e volta como "" no `aoMudar`.
 */
const VAZIO = '__ninho_vazio__';

export type OpcaoSeletor = { valor: string; rotulo: string; desabilitada?: boolean };

export function Seletor({
  valor,
  aoMudar,
  opcoes,
  placeholder,
  disabled,
  id,
  className,
  style,
  tamanho = 'normal',
  ...aria
}: {
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: OpcaoSeletor[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
  tamanho?: 'normal' | 'compacto';
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-label'?: string;
}) {
  const interno = (v: string) => (v === '' ? VAZIO : v);
  // Dentro de um <dialog> aberto com showModal (top layer), o menu precisa ir para o próprio dialog;
  // no body ele ficaria por trás do diálogo e sem receber cliques.
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const lembrarContainer = (el: HTMLButtonElement | null) => {
    const dialogo = el?.closest('dialog') ?? null;
    if (dialogo !== container) setContainer(dialogo);
  };
  return (
    <SelectPrimitive.Root
      // Sem opção vazia, "" mostra o placeholder (comportamento do Radix v2).
      value={opcoes.some((o) => o.valor === '') ? interno(valor) : valor}
      onValueChange={(v) => aoMudar(v === VAZIO ? '' : v)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        ref={lembrarContainer}
        id={id}
        className={['seletor', className].filter(Boolean).join(' ')}
        data-tamanho={tamanho}
        style={style}
        {...aria}
      >
        <SelectPrimitive.Value placeholder={placeholder ?? 'Escolha'} />
        <SelectPrimitive.Icon className="seletor__icone">
          <IconeSetaBaixo width={16} height={16} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal container={container ?? undefined}>
        <SelectPrimitive.Content className="seletor__menu" position="item-aligned">
          <SelectPrimitive.ScrollUpButton className="seletor__rolar">
            <IconeSetaCima width={16} height={16} />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="seletor__lista">
            {opcoes.map((o) => (
              <SelectPrimitive.Item key={o.valor} value={interno(o.valor)} disabled={o.desabilitada} className="seletor__item">
                <SelectPrimitive.ItemText>{o.rotulo}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="seletor__marca">
                  <IconeCheck width={16} height={16} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="seletor__rolar">
            <IconeSetaBaixo width={16} height={16} />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
