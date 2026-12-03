import { beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { chaveLimite, novoAparelho } from '../src/comum/anonimato.js';
import { ErroNinho, paraErroNinho } from '../src/comum/erros.js';
import { lerCursor, pagina, validar } from '../src/comum/http.js';
import { RespostaEnvio, UUID_V4 } from '../src/comum/contratos.js';
import { resumoColetas } from '../src/painel/rotas/cadastros.js';
import { textoPedido } from '../src/painel/rotas/resultados.js';

beforeAll(() => {
  process.env.NINHO_DB_URL = 'postgresql://ninguem@127.0.0.1:1/nada'; // nunca conecta nestes testes
});

describe('backend: unidade', () => {
  it('erros do banco viram códigos da spec 03, sem mensagem interna', () => {
    const regra = paraErroNinho({ message: 'ninho:coleta_fechada', detail: 'Esta coleta já foi encerrada.' });
    expect(regra.codigo).toBe('coleta_fechada');
    expect(regra.status).toBe(410);
    expect(regra.message).toBe('Esta coleta já foi encerrada.');

    const check = paraErroNinho({ code: '23514', message: 'new row violates check constraint "programas_minimo_respostas_check"' });
    expect(check.codigo).toBe('entrada_invalida');
    expect(check.message).not.toContain('constraint');

    const desconhecido = paraErroNinho(new Error('connection refused at 10.0.0.3'));
    expect(desconhecido.codigo).toBe('erro_interno');
    expect(desconhecido.status).toBe(500);
    expect(desconhecido.message).not.toContain('10.0.0.3');

    expect(paraErroNinho({ message: 'ninho:codigo_inventado' }).codigo).toBe('erro_interno');
    expect(paraErroNinho({ code: '23505' }).status).toBe(409);
  });

  it('validação devolve 400 com campos', () => {
    let erro: unknown;
    try {
      validar(RespostaEnvio, { itens: [{ perguntaId: 'x' }] });
    } catch (e) {
      erro = e;
    }
    expect(erro).toBeInstanceOf(ErroNinho);
    const e = erro as ErroNinho;
    expect(e.codigo).toBe('entrada_invalida');
    expect(Object.keys(e.campos ?? {}).some((k) => k.startsWith('itens.0.perguntaId'))).toBe(true);
    expect(validar(z.object({ n: z.coerce.number() }), { n: '3' })).toEqual({ n: 3 });
  });

  it('paginação por cursor', () => {
    expect(lerCursor(undefined)).toBe(0);
    expect(lerCursor('lixo%%')).toBe(0);
    const p = pagina([1, 2, 3], 2, 0);
    expect(p.itens).toEqual([1, 2]);
    expect(lerCursor(p.proximoCursor!)).toBe(2);
    expect(pagina([1, 2], 2, 0).proximoCursor).toBeNull();
  });

  it('chave do limite de envios: hash de IP, sal e dia, sem o IP em claro', async () => {
    const dia = new Date('2026-12-07T12:00:00Z');
    const a = await chaveLimite('200.1.2.3', 'sal', dia);
    const b = await chaveLimite('200.1.2.3', 'sal', dia);
    expect(a).toEqual(b);
    expect(a.length).toBe(32);
    expect(a).not.toEqual(await chaveLimite('200.1.2.3', 'outro-sal', dia));
    expect(a).not.toEqual(await chaveLimite('200.1.2.3', 'sal', new Date('2026-12-08T12:00:00Z')));
    expect(new TextDecoder().decode(a)).not.toContain('200.1.2.3');
  });

  it('aparelho novo é UUID v4', () => {
    for (let i = 0; i < 20; i++) expect(novoAparelho()).toMatch(UUID_V4);
  });

  it('resumo das coletas na lista de ações', () => {
    expect(resumoColetas([])).toBeNull();
    expect(resumoColetas([{ momento: 'pre', status: 'fechada' }, { momento: 'pos', status: 'aberta' }])).toEqual({
      texto: 'Pré e pós',
      status: 'aberta',
    });
    expect(
      resumoColetas([
        { momento: 'diagnostico', status: 'fechada' },
        { momento: 'pre', status: 'agendada' },
        { momento: 'pos', status: 'agendada' },
      ]),
    ).toEqual({ texto: 'Diagnóstico, pré e pós', status: 'agendada' });
  });

  it('pedido de relatório com ids e regra da NR-1', () => {
    const t = textoPedido({ empresa: 'Hexagon', programa: 'Rotina Fluida', programaId: 'abc' });
    expect(t).toContain('programa_id abc');
    expect(t).toContain('`dados_relatorio`');
    expect(t).toContain('NR-1');
    const ta = textoPedido({ empresa: 'Hexagon', programa: 'Rotina Fluida', programaId: 'abc', acao: { id: 'x1', nome: 'Vivência Integração' } });
    expect(ta).toContain('acao_id x1');
  });
});
