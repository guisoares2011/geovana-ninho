import { describe, expect, it } from 'vitest';
import {
  ALFABETO_TOKEN,
  AntesDepois,
  ColetaAtualizar,
  ColetaCriar,
  EmpresaCriar,
  FormularioPublico,
  MetricaCriar,
  PerguntaEntrada,
  ProgramaCriar,
  RascunhoSalvar,
  RespostaEnvio,
  RespostaErro,
  TokenColeta,
  UUID_V4,
  montarCaminho,
} from '../src/index.ts';

const uuid = '6f1c9c1e-0f7b-4a0e-9a31-2b7c8f0d4e11';

describe('cadastros', () => {
  it('aceita empresa com só o nome e rejeita sigla longa', () => {
    expect(EmpresaCriar.safeParse({ nome: 'Hexagon' }).success).toBe(true);
    expect(EmpresaCriar.safeParse({ nome: 'Hexagon', sigla: 'HEXA' }).success).toBe(false);
    expect(EmpresaCriar.safeParse({ nome: '  ' }).success).toBe(false);
  });

  it('nunca aceita mínimo de respostas abaixo de 5', () => {
    expect(ProgramaCriar.safeParse({ nome: 'Rotina Fluida', minimoRespostas: 4 }).success).toBe(false);
    expect(ProgramaCriar.safeParse({ nome: 'Rotina Fluida', minimoRespostas: 5 }).success).toBe(true);
  });

  it('coleta: fechamento depois da abertura', () => {
    const base = { formularioId: uuid, momento: 'pre' };
    expect(ColetaCriar.safeParse({ ...base, abreEm: '2026-12-07T13:00:00Z', fechaEm: '2026-12-07T12:00:00Z' }).success).toBe(false);
    expect(ColetaCriar.safeParse({ ...base, abreEm: '2026-12-07T13:00:00Z', fechaEm: '2026-12-07T15:00:00Z' }).success).toBe(true);
  });

  it('coleta: ação de status ou janela, não as duas', () => {
    expect(ColetaAtualizar.safeParse({ acao: 'fechar' }).success).toBe(true);
    expect(ColetaAtualizar.safeParse({ acao: 'apagar' }).success).toBe(false);
    expect(ColetaAtualizar.safeParse({ fechaEm: null }).success).toBe(true);
    expect(ColetaAtualizar.safeParse({}).success).toBe(false);
    expect(ColetaAtualizar.safeParse({ acao: 'fechar', fechaEm: null }).success).toBe(false);
  });
});

describe('formulários e métricas', () => {
  it('texto livre não pode ser mapeado', () => {
    const r = PerguntaEntrada.safeParse({ ordem: 1, texto: 'Recado', tipo: 'texto_livre', metricaId: uuid });
    expect(r.success).toBe(false);
  });

  it('pergunta demográfica é escolha única e sem métrica', () => {
    const itens = [
      { valor: 'ate_30', rotulo: 'Até 30 anos' },
      { valor: 'mais_30', rotulo: 'Mais de 30 anos' },
    ];
    expect(PerguntaEntrada.safeParse({ ordem: 1, texto: 'Idade', tipo: 'escolha_unica', demografica: true, opcoes: { itens } }).success).toBe(true);
    expect(PerguntaEntrada.safeParse({ ordem: 1, texto: 'Idade', tipo: 'numero', demografica: true }).success).toBe(false);
  });

  it('escolha sem métrica precisa de opções', () => {
    expect(PerguntaEntrada.safeParse({ ordem: 1, texto: 'Área', tipo: 'escolha_unica' }).success).toBe(false);
    expect(PerguntaEntrada.safeParse({ ordem: 1, texto: 'Práticas', tipo: 'multipla_escolha', metricaId: uuid }).success).toBe(true);
  });

  it('rascunho rejeita ordem repetida', () => {
    const p = { texto: 'Estresse agora', tipo: 'escala_0_10' };
    expect(RascunhoSalvar.safeParse({ perguntas: [{ ...p, ordem: 1 }, { ...p, ordem: 1 }] }).success).toBe(false);
    expect(RascunhoSalvar.safeParse({ perguntas: [{ ...p, ordem: 1 }, { ...p, ordem: 2 }] }).success).toBe(true);
  });

  it('métrica de categoria precisa de opções', () => {
    const base = { chave: 'praticas', nome: 'Práticas', tipoEscala: 'categoria', sentido: 'neutro', dominio: 'pratica' };
    expect(MetricaCriar.safeParse(base).success).toBe(false);
    expect(
      MetricaCriar.safeParse({
        ...base,
        opcoes: [
          { valor: 'respiracao', rotulo: 'Respiração' },
          { valor: 'meditacao', rotulo: 'Meditação' },
        ],
      }).success,
    ).toBe(true);
    expect(MetricaCriar.safeParse({ ...base, chave: 'Praticas Semana' }).success).toBe(false);
  });
});

describe('página pública', () => {
  it('coleta fechada não traz dados da empresa', () => {
    const r = FormularioPublico.parse({ coleta: { status: 'fechada', empresaNome: 'Hexagon' }, perguntas: [] });
    expect(r.coleta).toEqual({ status: 'fechada' });
  });

  it('envio aceita aparelho qualquer (o backend troca se não for UUID v4) e limita texto a 1.000', () => {
    expect(RespostaEnvio.safeParse({ aparelho: 'lixo', itens: [] }).success).toBe(true);
    expect(RespostaEnvio.safeParse({ itens: [{ perguntaId: uuid, valorTexto: 'a'.repeat(1001) }] }).success).toBe(false);
    expect(UUID_V4.test(uuid)).toBe(true);
    expect(UUID_V4.test('00000000-0000-1000-8000-000000000000')).toBe(false);
  });

  it('token de coleta usa só o alfabeto sem ambíguos', () => {
    expect(ALFABETO_TOKEN).not.toMatch(/[01lIoO]/);
    expect(ALFABETO_TOKEN).toHaveLength(54);
    expect(TokenColeta.safeParse('abcDEF2345').success).toBe(true);
    expect(TokenColeta.safeParse('abcDEF234O').success).toBe(false);
    expect(TokenColeta.safeParse('abc').success).toBe(false);
  });
});

describe('resultados', () => {
  it('valor suprimido não tem n nem média', () => {
    const ad = AntesDepois.parse({
      metrica: { chave: 'estresse_agora', nome: 'Estresse', sentido: 'menor_melhor', minimo: 0, maximo: 10 },
      antes: { n: null, media: null, suprimido: true },
      depois: { n: 6, media: 4.2, suprimido: false },
      variacao: null,
      melhora: null,
      pareado: null,
    });
    expect(ad.antes.suprimido).toBe(true);
  });
});

describe('utilitários', () => {
  it('monta caminhos com escape', () => {
    expect(montarCaminho('/empresas/:id', { id: 'a b' })).toBe('/empresas/a%20b');
    expect(() => montarCaminho('/empresas/:id')).toThrow();
  });

  it('erro padrão', () => {
    expect(RespostaErro.safeParse({ erro: { codigo: 'coleta_fechada', mensagem: 'Esta coleta já foi encerrada.' } }).success).toBe(true);
    expect(RespostaErro.safeParse({ erro: { codigo: 'outro', mensagem: '' } }).success).toBe(false);
  });
});
