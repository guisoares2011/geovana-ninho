import { z } from 'zod';
import { pagina } from './comum.js';
import {
  Acao,
  AcaoAtualizar,
  AcaoCriar,
  AcaoDetalhe,
  AcaoLinha,
  Coleta,
  ColetaAtualizar,
  ColetaCriar,
  Empresa,
  EmpresaAtualizar,
  EmpresaCriar,
  EmpresaDetalhe,
  EmpresaResumo,
  IndicadorExterno,
  IndicadorExternoCriar,
  Programa,
  ProgramaAtualizar,
  ProgramaCriar,
} from './cadastros.js';
import {
  FormularioCriar,
  FormularioDetalhe,
  FormularioItem,
  Metrica,
  MetricaAtualizar,
  MetricaCriar,
  RascunhoSalvar,
  Versao,
} from './formularios.js';
import { FormularioPublico, RespostaEnviada, RespostaEnvio } from './publico.js';
import { PanoramaEmpresa, PanoramaPrograma, PedidoRelatorio, ResultadosAcao, ResultadosInicio } from './resultados.js';
import { Configuracoes, ConfiguracoesSalvar } from './configuracoes.js';

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type Rota = {
  metodo: Metodo;
  /** Caminho no formato do Hono (`/empresas/:id`). */
  caminho: string;
  corpo?: z.ZodTypeAny;
  resposta: z.ZodTypeAny | null;
};

const rota = <R extends Rota>(r: R) => r;

/** Rotas da Edge Function `api` (spec 03). */
export const ROTAS_API = {
  listarEmpresas: rota({ metodo: 'GET', caminho: '/empresas', resposta: pagina(EmpresaResumo) }),
  criarEmpresa: rota({ metodo: 'POST', caminho: '/empresas', corpo: EmpresaCriar, resposta: Empresa }),
  obterEmpresa: rota({ metodo: 'GET', caminho: '/empresas/:id', resposta: EmpresaDetalhe }),
  atualizarEmpresa: rota({ metodo: 'PATCH', caminho: '/empresas/:id', corpo: EmpresaAtualizar, resposta: Empresa }),
  criarPrograma: rota({ metodo: 'POST', caminho: '/empresas/:id/programas', corpo: ProgramaCriar, resposta: Programa }),
  atualizarPrograma: rota({ metodo: 'PATCH', caminho: '/programas/:id', corpo: ProgramaAtualizar, resposta: Programa }),
  listarIndicadores: rota({ metodo: 'GET', caminho: '/programas/:id/indicadores', resposta: z.array(IndicadorExterno) }),
  criarIndicador: rota({
    metodo: 'POST',
    caminho: '/programas/:id/indicadores',
    corpo: IndicadorExternoCriar,
    resposta: IndicadorExterno,
  }),

  listarAcoes: rota({ metodo: 'GET', caminho: '/acoes', resposta: pagina(AcaoLinha) }),
  criarAcao: rota({ metodo: 'POST', caminho: '/programas/:id/acoes', corpo: AcaoCriar, resposta: Acao }),
  obterAcao: rota({ metodo: 'GET', caminho: '/acoes/:id', resposta: AcaoDetalhe }),
  atualizarAcao: rota({ metodo: 'PATCH', caminho: '/acoes/:id', corpo: AcaoAtualizar, resposta: Acao }),
  criarColeta: rota({ metodo: 'POST', caminho: '/acoes/:id/coletas', corpo: ColetaCriar, resposta: Coleta }),
  atualizarColeta: rota({ metodo: 'PATCH', caminho: '/coletas/:id', corpo: ColetaAtualizar, resposta: Coleta }),
  /** Devolve imagem (PNG ou SVG), não JSON. */
  qrColeta: rota({ metodo: 'GET', caminho: '/coletas/:id/qr', resposta: null }),

  listarFormularios: rota({ metodo: 'GET', caminho: '/formularios', resposta: pagina(FormularioItem) }),
  criarFormulario: rota({ metodo: 'POST', caminho: '/formularios', corpo: FormularioCriar, resposta: FormularioDetalhe }),
  obterFormulario: rota({ metodo: 'GET', caminho: '/formularios/:id', resposta: FormularioDetalhe }),
  salvarRascunho: rota({ metodo: 'PUT', caminho: '/formularios/:id/rascunho', corpo: RascunhoSalvar, resposta: Versao }),
  publicarFormulario: rota({ metodo: 'POST', caminho: '/formularios/:id/publicar', resposta: Versao }),
  listarMetricas: rota({ metodo: 'GET', caminho: '/metricas', resposta: pagina(Metrica) }),
  criarMetrica: rota({ metodo: 'POST', caminho: '/metricas', corpo: MetricaCriar, resposta: Metrica }),
  atualizarMetrica: rota({ metodo: 'PATCH', caminho: '/metricas/:id', corpo: MetricaAtualizar, resposta: Metrica }),

  resultadosInicio: rota({ metodo: 'GET', caminho: '/resultados/inicio', resposta: ResultadosInicio }),
  /** Aba Resultados com "Todos os programas". Aceita `?metrica=chave`; sem ela, a métrica principal da empresa. */
  resultadosEmpresa: rota({ metodo: 'GET', caminho: '/resultados/empresas/:id', resposta: PanoramaEmpresa }),
  /** Aba Resultados com um programa escolhido. */
  resultadosPrograma: rota({ metodo: 'GET', caminho: '/resultados/programas/:id', resposta: PanoramaPrograma }),
  resultadosAcao: rota({ metodo: 'GET', caminho: '/resultados/acoes/:id', resposta: ResultadosAcao }),
  pedidoRelatorio: rota({ metodo: 'GET', caminho: '/relatorio/pedido', resposta: PedidoRelatorio }),

  obterConfiguracoes: rota({ metodo: 'GET', caminho: '/configuracoes', resposta: Configuracoes }),
  salvarConfiguracoes: rota({ metodo: 'PUT', caminho: '/configuracoes', corpo: ConfiguracoesSalvar, resposta: Configuracoes }),
} as const;

/** Rotas da Edge Function `public-api`. */
export const ROTAS_PUBLICAS = {
  obterFormulario: rota({ metodo: 'GET', caminho: '/c/:token', resposta: FormularioPublico }),
  enviarResposta: rota({ metodo: 'POST', caminho: '/c/:token/respostas', corpo: RespostaEnvio, resposta: RespostaEnviada }),
  saude: rota({ metodo: 'GET', caminho: '/saude', resposta: z.object({ ok: z.literal(true) }) }),
} as const;

export type RotasApi = typeof ROTAS_API;
export type NomeRotaApi = keyof RotasApi;
export type RespostaDe<R extends Rota> = R['resposta'] extends z.ZodTypeAny ? z.infer<R['resposta']> : void;
export type CorpoDe<R extends Rota> = R['corpo'] extends z.ZodTypeAny ? z.input<R['corpo']> : never;

/** Troca `:param` pelos valores, com escape. */
export function montarCaminho(caminho: string, params: Record<string, string> = {}): string {
  return caminho.replace(/:([a-zA-Z]+)/g, (_, nome: string) => {
    const valor = params[nome];
    if (valor === undefined) throw new Error(`Parâmetro ausente: ${nome}`);
    return encodeURIComponent(valor);
  });
}
