/**
 * Copia um texto que ainda vai chegar (ex.: resposta da api) para a área de transferência.
 *
 * Safari e outros navegadores só deixam copiar durante o clique. Se o código espera a api e só depois chama
 * `writeText`, a cópia é recusada. Por isso a cópia começa já no clique, com um `ClipboardItem` que recebe a
 * promessa do texto. Onde isso não existe, cai no `writeText` depois que o texto chega.
 *
 * Chame sem `await` antes, direto no manipulador do clique.
 */
export async function copiarTextoQueVaiChegar(texto: Promise<string>): Promise<void> {
  const area = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  if (!area) throw new Error('Área de transferência indisponível.');
  if (typeof ClipboardItem !== 'undefined' && typeof area.write === 'function') {
    try {
      await area.write([new ClipboardItem({ 'text/plain': texto.then((t) => new Blob([t], { type: 'text/plain' })) })]);
      return;
    } catch {
      // Segue para o caminho simples; se o texto falhou, o erro da api aparece no await abaixo.
    }
  }
  await area.writeText(await texto);
}
