import type { FormatoAcao, Momento, Sentido, StatusColeta, StatusPrograma, TipoAcao, TipoEscala, TipoPergunta } from '@ninho/shared';

/** Datas guardadas em UTC e mostradas em America/Sao_Paulo (CLAUDE.md). */
export const FUSO = 'America/Sao_Paulo';

const fmtDia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtDiaCurto = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: 'short' });
const fmtDataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const fmtMesAno = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, month: 'long', year: 'numeric' });

export const dataHora = (iso: string | null | undefined) => (iso ? fmtDataHora.format(new Date(iso)) : 'Data a definir');
export const dia = (iso: string | null | undefined) => (iso ? fmtDia.format(new Date(iso)) : 'Data a definir');
export const diaCurto = (iso: string | null | undefined) => (iso ? fmtDiaCurto.format(new Date(iso)).replace('.', '') : '—');
export const mesAno = (d: Date = new Date()) => fmtMesAno.format(d);

/** Dia sem hora (AAAA-MM-DD) mostrado como DD/MM/AAAA, sem conversão de fuso. */
export const diaSimples = (d: string | null | undefined) => {
  if (!d) return '—';
  const [a, m, di] = d.split('-');
  return `${di}/${m}/${a}`;
};

/** Converte ISO UTC para o valor de um `<input type="datetime-local">` no fuso de São Paulo. */
export function isoParaLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? '00';
  return `${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}`;
}

/** Converte o valor de um `<input type="datetime-local">` (horário de São Paulo) para ISO UTC. */
export function localParaIso(local: string): string | null {
  if (!local) return null;
  const [d, h] = local.split('T');
  if (!d || !h) return null;
  const [ano, mes, di] = d.split('-').map(Number);
  const [hora, min] = h.split(':').map(Number);
  const palpite = Date.UTC(ano!, mes! - 1, di!, hora!, min!);
  // Descobre o deslocamento do fuso naquele instante e corrige.
  const deslocado = new Date(isoParaLocal(new Date(palpite).toISOString()) + ':00Z').getTime();
  const diff = deslocado - palpite;
  return new Date(palpite - diff).toISOString();
}

export const numero = (v: number | null | undefined, casas = 1) =>
  v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });

/** −0.36 → "−36%". Percentuais arredondados ao inteiro (spec 06). */
export function percentual(v: number | null | undefined, comSinal = false): string {
  if (v === null || v === undefined) return '—';
  const inteiro = Math.round(v * 100);
  const sinal = comSinal ? (inteiro > 0 ? '+' : inteiro < 0 ? '−' : '') : inteiro < 0 ? '−' : '';
  return `${sinal}${Math.abs(inteiro)}%`;
}

export const ROTULO_TIPO_ACAO: Record<TipoAcao, string> = {
  encontro: 'Encontro',
  vivencia: 'Vivência',
  palestra: 'Palestra',
  oficina: 'Oficina',
  diagnostico: 'Diagnóstico',
  pratica: 'Prática',
};

export const ROTULO_FORMATO: Record<FormatoAcao, string> = {
  online: 'Online',
  presencial: 'Presencial',
  hibrido: 'Híbrido',
};

export const ROTULO_MOMENTO: Record<Momento, string> = {
  diagnostico: 'Diagnóstico',
  pre: 'Pré',
  pos: 'Pós',
  pulso: 'Pulso',
  fechamento: 'Fechamento',
  acompanhamento: 'Acompanhamento',
};

export const ROTULO_STATUS_COLETA: Record<StatusColeta, string> = {
  agendada: 'Agendada',
  aberta: 'Aberta',
  fechada: 'Fechada',
};

export const ROTULO_STATUS_PROGRAMA: Record<StatusPrograma, string> = {
  rascunho: 'Rascunho',
  ativo: 'Ativo',
  encerrado: 'Encerrado',
};

export const ROTULO_TIPO_PERGUNTA: Record<TipoPergunta, string> = {
  escala_0_10: 'Escala 0–10',
  likert_1_5: 'Likert 1–5',
  sim_nao: 'Sim ou não',
  escolha_unica: 'Escolha única',
  multipla_escolha: 'Múltipla escolha',
  numero: 'Número',
  texto_livre: 'Texto livre',
};

export const ROTULO_TIPO_ESCALA: Record<TipoEscala, string> = {
  escala_0_10: 'Escala 0–10',
  likert_1_5: 'Likert 1–5',
  sim_nao: 'Sim ou não',
  numero: 'Número',
  categoria: 'Categoria',
};

export const ROTULO_SENTIDO: Record<Sentido, string> = {
  maior_melhor: 'Maior é melhor',
  menor_melhor: 'Menor é melhor',
  neutro: 'Neutro',
};

export const mensagemProtegido = (minimo = 5) => `Menos de ${minimo} respostas: resultado protegido`;
