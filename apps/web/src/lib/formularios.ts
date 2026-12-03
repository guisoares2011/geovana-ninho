import { useState } from 'react';
import type { ZodType } from 'zod';
import { ErroApi } from './api.ts';

export type ErrosCampos = Record<string, string[] | undefined>;

/**
 * Validação de formulário com o schema do contrato (packages/shared) e leitura dos `campos`
 * devolvidos pela api em erros 400.
 */
export function useErros() {
  const [campos, setCampos] = useState<ErrosCampos>({});
  const [geral, setGeral] = useState<string | null>(null);

  function validar<T>(schema: ZodType<T>, dados: unknown): T | null {
    const r = schema.safeParse(dados);
    if (r.success) {
      setCampos({});
      setGeral(null);
      return r.data;
    }
    const plano = r.error.flatten();
    setCampos(plano.fieldErrors as ErrosCampos);
    setGeral(plano.formErrors[0] ?? null);
    return null;
  }

  function deErro(erro: unknown) {
    if (erro instanceof ErroApi) {
      setCampos(erro.campos ?? {});
      setGeral(erro.mensagem);
    } else {
      setGeral('Algo não saiu como esperado. Tente de novo.');
    }
  }

  function limpar() {
    setCampos({});
    setGeral(null);
  }

  return { campos, geral, validar, deErro, limpar, erro: (nome: string) => campos[nome]?.[0] };
}

/** Texto vazio vira null (campos opcionais). */
export const ouNulo = (v: string) => (v.trim() === '' ? null : v.trim());
export const numeroOuNulo = (v: string) => (v.trim() === '' ? null : Number(v));
