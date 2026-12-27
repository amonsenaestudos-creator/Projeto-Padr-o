import { describe, expect, it } from 'vitest';
import { DEFAULT_BUDGETS, evaluateBudget, parseInitialAssetUrls } from './bundleBudget.mjs';

const kb = (n: number) => n * 1024;

describe('orçamento de bundle — leitura do index.html', () => {
  it('extrai o script de entrada e os modulepreload, sem repetir nem pegar CSS', () => {
    const html = `
      <link rel="stylesheet" href="/assets/index-abc.css">
      <link rel="modulepreload" crossorigin href="/assets/react-vendor-1.js">
      <link rel="modulepreload" crossorigin href="/assets/sql-engine-2.js">
      <script type="module" crossorigin src="/assets/index-abc.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/react-vendor-1.js">
    `;
    expect(parseInitialAssetUrls(html)).toEqual([
      '/assets/index-abc.js', '/assets/react-vendor-1.js', '/assets/sql-engine-2.js',
    ]);
  });

  it('aceita atributos em ordem diferente e base path do GitHub Pages', () => {
    const html = `
      <link href="/Projeto-Padr-o/assets/vendor.js" rel="modulepreload">
      <script src="/Projeto-Padr-o/assets/main.js" type="module"></script>
    `;
    expect(parseInitialAssetUrls(html)).toEqual([
      '/Projeto-Padr-o/assets/main.js', '/Projeto-Padr-o/assets/vendor.js',
    ]);
  });

  it('devolve lista vazia sem scripts', () => {
    expect(parseInitialAssetUrls('<div id="root"></div>')).toEqual([]);
  });
});

describe('orçamento de bundle — avaliação', () => {
  const entries = [
    { file: 'assets/index-abc.js', rawBytes: kb(250), gzipBytes: kb(75) },
    { file: 'assets/react-vendor-1.js', rawBytes: kb(160), gzipBytes: kb(50) },
    { file: 'assets/DataPage-xyz.js', rawBytes: kb(96), gzipBytes: kb(26) },
    { file: 'assets/WorkoutSessionPage-xyz.js', rawBytes: kb(18), gzipBytes: kb(5) },
  ];
  const initialUrls = ['/assets/index-abc.js', '/assets/react-vendor-1.js'];

  it('aprova quando tudo está dentro do orçamento', () => {
    const result = evaluateBudget({ entries, initialUrls, budgets: DEFAULT_BUDGETS });
    expect(result.ok).toBe(true);
    expect(result.failures).toEqual([]);
    expect(result.totals.initialGzipKb).toBe(125);
    expect(result.totals.totalGzipKb).toBe(156);
    expect(result.totals.largestChunkFile).toBe('assets/index-abc.js');
    expect(result.totals.largestChunkGzipKb).toBe(75);
    expect(result.initialFiles).toEqual(['assets/index-abc.js', 'assets/react-vendor-1.js']);
  });

  it('casa o JS inicial mesmo com base path no index.html', () => {
    const result = evaluateBudget({
      entries, initialUrls: ['/Projeto-Padr-o/assets/index-abc.js', '/Projeto-Padr-o/assets/react-vendor-1.js'],
      budgets: DEFAULT_BUDGETS,
    });
    expect(result.ok).toBe(true);
    expect(result.totals.initialGzipKb).toBe(125);
  });

  it('reprova quando o JS inicial passa do limite', () => {
    const result = evaluateBudget({ entries, initialUrls, budgets: { ...DEFAULT_BUDGETS, initialGzipKb: 120 } });
    expect(result.ok).toBe(false);
    expect(result.failures.join(' ')).toMatch(/JS inicial 125 kB gz passou do orçamento de 120 kB gz/);
  });

  it('reprova quando o maior chunk passa do limite', () => {
    const result = evaluateBudget({ entries, initialUrls, budgets: { ...DEFAULT_BUDGETS, largestChunkGzipKb: 70 } });
    expect(result.ok).toBe(false);
    expect(result.failures.join(' ')).toMatch(/Maior chunk assets\/index-abc\.js \(75 kB gz\) passou do orçamento de 70 kB gz/);
  });

  it('reprova quando o total passa do limite', () => {
    const result = evaluateBudget({ entries, initialUrls, budgets: { ...DEFAULT_BUDGETS, totalJsGzipKb: 150 } });
    expect(result.ok).toBe(false);
    expect(result.failures.join(' ')).toMatch(/JS total 156 kB gz passou do orçamento de 150 kB gz/);
  });

  it('reprova quando o index.html aponta para um arquivo que não existe no dist', () => {
    const result = evaluateBudget({
      entries, initialUrls: ['/assets/index-abc.js', '/assets/sumiu.js'], budgets: DEFAULT_BUDGETS,
    });
    expect(result.ok).toBe(false);
    expect(result.failures.join(' ')).toMatch(/arquivo ausente no dist: \/assets\/sumiu\.js/);
    expect(result.totals.initialGzipKb).toBe(75);
  });

  it('reprova quando não há nenhum script no index.html', () => {
    const result = evaluateBudget({ entries, initialUrls: [], budgets: DEFAULT_BUDGETS });
    expect(result.ok).toBe(false);
    expect(result.failures.join(' ')).toMatch(/não referencia nenhum script JS/);
  });

  it('aprova exatamente no limite (o limite é inclusivo)', () => {
    const result = evaluateBudget({
      entries, initialUrls,
      budgets: { initialGzipKb: 125, largestChunkGzipKb: 75, totalJsGzipKb: 156 },
    });
    expect(result.ok).toBe(true);
  });
});
