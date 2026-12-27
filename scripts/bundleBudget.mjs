/**
 * Orçamento de bundle do ORBE (funções puras, testadas em bundleBudget.test.ts).
 *
 * Mede o JavaScript que o build gera em `dist/`:
 * - "inicial": scripts e modulepreload citados no index.html (o que o celular baixa para abrir o app);
 * - "maior chunk": o maior arquivo .js isolado (inclui páginas lazy);
 * - "total": soma de todos os .js gerados (o que pode ser baixado ao longo do uso).
 *
 * Tamanhos em kB gzip (nível 9), arredondados para 1 casa.
 * Linha de base medida em 27/12/2026, antes do painel de trabalho:
 * inicial 148 kB gz / maior chunk 75 kB gz / total 570 kB gz (119 arquivos).
 */
import zlib from 'node:zlib';

export const DEFAULT_BUDGETS = {
  initialGzipKb: 190,
  largestChunkGzipKb: 110,
  totalJsGzipKb: 750,
};

export function gzipSize(buffer) {
  return zlib.gzipSync(buffer, { level: 9 }).length;
}

/** URLs de scripts e modulepreload do index.html (na ordem em que aparecem, sem repetição). */
export function parseInitialAssetUrls(html) {
  const urls = [];
  const add = (url) => { if (url && !urls.includes(url)) urls.push(url); };
  for (const match of html.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"[^>]*>/gi)) add(match[1]);
  for (const match of html.matchAll(/<link\b[^>]*\brel="modulepreload"[^>]*\bhref="([^"]+\.js)"[^>]*>/gi)) add(match[1]);
  // href antes de rel (atributos em ordem diferente)
  for (const match of html.matchAll(/<link\b[^>]*\bhref="([^"]+\.js)"[^>]*\brel="modulepreload"[^>]*>/gi)) add(match[1]);
  return urls;
}

function matchesAsset(url, file) {
  const cleanUrl = String(url).replace(/^https?:\/\/[^/]+/i, '').replace(/^\/+/, '');
  const cleanFile = String(file).replace(/^\/+/, '');
  return cleanUrl === cleanFile || cleanUrl.endsWith(`/${cleanFile}`);
}

function kb(bytes) {
  return Math.round((bytes / 1024) * 10) / 10;
}

/**
 * @param {object} input
 * @param {Array<{ file: string, rawBytes: number, gzipBytes: number }>} input.entries
 * @param {string[]} input.initialUrls
 * @param {typeof DEFAULT_BUDGETS} [input.budgets]
 */
export function evaluateBudget({ entries, initialUrls, budgets = DEFAULT_BUDGETS }) {
  const failures = [];
  const initialEntries = [];
  const missingInitial = [];

  for (const url of initialUrls) {
    const found = entries.find((entry) => matchesAsset(url, entry.file));
    if (found) initialEntries.push(found);
    else missingInitial.push(url);
  }

  if (initialUrls.length === 0) failures.push('index.html não referencia nenhum script JS.');
  if (missingInitial.length > 0) failures.push(`index.html referencia arquivo ausente no dist: ${missingInitial.join(', ')}`);

  const totalRaw = entries.reduce((sum, entry) => sum + entry.rawBytes, 0);
  const totalGzip = entries.reduce((sum, entry) => sum + entry.gzipBytes, 0);
  const initialRaw = initialEntries.reduce((sum, entry) => sum + entry.rawBytes, 0);
  const initialGzip = initialEntries.reduce((sum, entry) => sum + entry.gzipBytes, 0);
  const largest = entries.reduce((best, entry) => (!best || entry.gzipBytes > best.gzipBytes ? entry : best), null);

  if (kb(initialGzip) > budgets.initialGzipKb) {
    failures.push(`JS inicial ${kb(initialGzip)} kB gz passou do orçamento de ${budgets.initialGzipKb} kB gz.`);
  }
  if (largest && kb(largest.gzipBytes) > budgets.largestChunkGzipKb) {
    failures.push(`Maior chunk ${largest.file} (${kb(largest.gzipBytes)} kB gz) passou do orçamento de ${budgets.largestChunkGzipKb} kB gz.`);
  }
  if (kb(totalGzip) > budgets.totalJsGzipKb) {
    failures.push(`JS total ${kb(totalGzip)} kB gz passou do orçamento de ${budgets.totalJsGzipKb} kB gz.`);
  }

  return {
    ok: failures.length === 0,
    failures,
    initialFiles: initialEntries.map((entry) => entry.file),
    totals: {
      files: entries.length,
      initialRawKb: kb(initialRaw),
      initialGzipKb: kb(initialGzip),
      totalRawKb: kb(totalRaw),
      totalGzipKb: kb(totalGzip),
      largestChunkFile: largest?.file ?? null,
      largestChunkGzipKb: largest ? kb(largest.gzipBytes) : 0,
    },
  };
}
