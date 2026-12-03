import { expect, test, type Page } from '@playwright/test';

// A API fica na mesma origem do front (Vercel Function em /api); aqui ela é sempre mockada.
const API = '**/api/publico';
const PERGUNTA_ESTRESSE = '11111111-1111-4111-8111-111111111111';
const PERGUNTA_PRATICAS = '22222222-2222-4222-8222-222222222222';
const PERGUNTA_RECADO = '33333333-3333-4333-8333-333333333333';
const APARELHO = '6f1c9c1e-0f7b-4a0e-9a31-2b7c8f0d4e11';

const formularioAberto = {
  coleta: {
    status: 'aberta',
    empresaNome: 'Hexagon',
    programaNome: 'Rotina Fluida',
    acaoNome: 'Vivência Integração',
    momento: 'pos',
    programaRef: 'q3Lk8xRef',
    pareia: true,
    consentimento: 'Suas respostas são anônimas. Não pedimos nome, e-mail nem telefone.',
  },
  perguntas: [
    {
      id: PERGUNTA_ESTRESSE,
      ordem: 1,
      secao: null,
      texto: 'Como está seu nível de estresse agora?',
      ajuda: null,
      tipo: 'escala_0_10',
      obrigatoria: true,
      opcoes: null,
      rotulos: { min: 'nada', max: 'muito' },
      minimo: 0,
      maximo: 10,
    },
    {
      id: PERGUNTA_PRATICAS,
      ordem: 2,
      secao: null,
      texto: 'Quais práticas você usou na semana?',
      ajuda: null,
      tipo: 'multipla_escolha',
      obrigatoria: true,
      opcoes: [
        { valor: 'respiracao', rotulo: 'Respiração' },
        { valor: 'aromaterapia', rotulo: 'Aromaterapia' },
      ],
      rotulos: null,
      minimo: null,
      maximo: null,
    },
    {
      id: PERGUNTA_RECADO,
      ordem: 3,
      secao: null,
      texto: 'Quer deixar um recado sobre o encontro?',
      ajuda: null,
      tipo: 'texto_livre',
      obrigatoria: false,
      opcoes: null,
      rotulos: null,
      minimo: null,
      maximo: null,
    },
  ],
};

async function mockar(page: Page, token: string, formulario: unknown, aoEnviar?: (corpo: unknown) => void) {
  await page.route(`${API}/c/${token}`, (rota) => rota.fulfill({ json: formulario }));
  await page.route(`${API}/c/${token}/respostas`, async (rota) => {
    aoEnviar?.(rota.request().postDataJSON());
    await rota.fulfill({
      status: 201,
      json: { aparelho: APARELHO, proximaAcao: { nome: 'Encontro Habitar', inicio: '2026-12-15T17:30:00Z' } },
    });
  });
}

test('responde do começo ao obrigado sem login e guarda o código do aparelho', async ({ page }) => {
  let enviado: { aparelho?: unknown; duracaoSeg?: unknown; itens: unknown[] } | null = null;
  await mockar(page, 'abcDEF2345', formularioAberto, (c) => (enviado = c as typeof enviado));

  await page.goto('/r/abcDEF2345');
  await expect(page.getByRole('heading', { name: 'Vivência Integração' })).toBeVisible();
  await expect(page.getByText('Rotina Fluida · Hexagon')).toBeVisible();

  const comecar = page.getByRole('button', { name: 'Começar' });
  await expect(comecar).toBeDisabled();
  await page.getByLabel('Li e concordo').check();
  await comecar.click();

  // Escala 0–10 em grade de 4 colunas, botões grandes.
  const botao4 = page.getByRole('button', { name: '4', exact: true });
  const caixa = await botao4.boundingBox();
  expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(56);
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  await botao4.click();
  await expect(botao4).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Próxima' }).click();

  await page.getByRole('checkbox', { name: 'Respiração' }).click();
  await page.getByRole('checkbox', { name: 'Aromaterapia' }).click();
  await page.getByRole('button', { name: 'Próxima' }).click();

  await expect(page.getByText('Opcional')).toBeVisible();
  await page.getByRole('textbox').fill('Consegui parar antes de dormir.');
  await page.getByRole('button', { name: 'Enviar' }).click();

  await expect(page.getByRole('heading', { name: 'Obrigada por responder' })).toBeVisible();
  await expect(page.getByText('Se honre, Se ame, Se cuide, Se priorize. Todos os dias.')).toBeVisible();
  await expect(page.getByText('Encontro Habitar')).toBeVisible();

  expect(enviado).not.toBeNull();
  expect(enviado!.aparelho).toBeNull();
  expect(typeof enviado!.duracaoSeg).toBe('number');
  expect(enviado!.itens).toEqual([
    { perguntaId: PERGUNTA_ESTRESSE, valorNum: 4 },
    { perguntaId: PERGUNTA_PRATICAS, valorOpcoes: ['respiracao', 'aromaterapia'] },
    { perguntaId: PERGUNTA_RECADO, valorTexto: 'Consegui parar antes de dormir.' },
  ]);

  const guardado = await page.evaluate(() => ({
    aparelho: localStorage.getItem('ninho:aparelho:q3Lk8xRef'),
    respondida: localStorage.getItem('ninho:respondida:abcDEF2345'),
  }));
  expect(guardado.aparelho).toBe(APARELHO);
  expect(guardado.respondida).toBe('1');

  // Segunda coleta do mesmo programa: o front só manda o código que já tem.
  await mockar(page, 'xyzDEF2345', formularioAberto, (c) => (enviado = c as typeof enviado));
  await page.goto('/r/xyzDEF2345');
  await page.getByLabel('Li e concordo').check();
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: 'Próxima' }).click();
  await page.getByRole('checkbox', { name: 'Respiração' }).click();
  await page.getByRole('button', { name: 'Próxima' }).click();
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('heading', { name: 'Obrigada por responder' })).toBeVisible();
  expect(enviado!.aparelho).toBe(APARELHO);
});

test('coleta fechada mostra mensagem gentil sem dados da empresa', async ({ page }) => {
  await mockar(page, 'fechDEF234', { coleta: { status: 'fechada' }, perguntas: [] });
  await page.goto('/r/fechDEF234');
  await expect(page.getByRole('heading', { name: 'Este formulário já foi encerrado' })).toBeVisible();
  await expect(page.getByText('Hexagon')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Começar' })).toHaveCount(0);
});

test('página pública não carrega Recharts nem supabase-js nem chama terceiros', async ({ page }) => {
  const externos: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (!['localhost', 'e2e.invalid', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) externos.push(r.url());
  });
  const scripts: { url: string; texto: string }[] = [];
  page.on('response', async (r) => {
    if (r.url().endsWith('.js')) scripts.push({ url: r.url(), texto: await r.text() });
  });
  await mockar(page, 'abcDEF2345', formularioAberto);
  await page.goto('/r/abcDEF2345');
  await expect(page.getByRole('heading', { name: 'Vivência Integração' })).toBeVisible();
  expect(externos).toEqual([]);
  expect(scripts.length).toBeGreaterThan(0);
  // O pacote do painel (telas e Recharts) só é baixado depois do login; supabase-js nunca vai para o navegador.
  expect(scripts.filter((s) => /\/Painel-/.test(s.url))).toEqual([]);
  expect(scripts.some((s) => /recharts|supabase|GoTrueClient/i.test(s.texto))).toBe(false);
});
