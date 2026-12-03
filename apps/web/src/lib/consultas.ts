import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import type { NomeRotaApi, RespostaDe, RotasApi } from '@ninho/shared';
import { chamarApi, type ErroApi, type OpcoesChamada } from './api.ts';

type Resposta<N extends NomeRotaApi> = RespostaDe<RotasApi[N]>;

/** Consulta de leitura numa rota da `api`. A chave inclui parâmetros e filtros. */
export function useConsulta<N extends NomeRotaApi>(
  nome: N,
  opcoes: Omit<OpcoesChamada<RotasApi[N]>, 'corpo' | 'sinal'> = {},
  config: Omit<UseQueryOptions<Resposta<N>, ErroApi>, 'queryKey' | 'queryFn'> = {},
) {
  return useQuery<Resposta<N>, ErroApi>({
    queryKey: [nome, opcoes.params ?? {}, opcoes.query ?? {}],
    queryFn: ({ signal }) => chamarApi(nome, { ...opcoes, sinal: signal }),
    ...config,
  });
}

/** Escrita numa rota da `api`. Depois do sucesso, todas as consultas são atualizadas. */
export function useMutacao<N extends NomeRotaApi>(nome: N) {
  const cliente = useQueryClient();
  return useMutation<Resposta<N>, ErroApi, OpcoesChamada<RotasApi[N]>>({
    mutationFn: (opcoes) => chamarApi(nome, opcoes),
    onSuccess: () => cliente.invalidateQueries(),
  });
}
