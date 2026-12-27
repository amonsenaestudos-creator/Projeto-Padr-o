#!/usr/bin/env node
/**
 * Confere o orçamento de bundle depois do build (`npm run build` já chama este script).
 * Rode sozinho com `npm run budget` depois de um build.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DEFAULT_BUDGETS, evaluateBudget, gzipSize, parseInitialAssetUrls } from './bundleBudget.mjs';

const dist = join(process.cwd(), 'dist');
const indexPath = join(dist, 'index.html');

if (!existsSync(indexPath)) {
  console.error('[budget] dist/index.html não encontrado. Rode `npm run build` antes.');
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.js')) out.push(full);
  }
  return out;
}

const html = readFileSync(indexPath, 'utf8');
const initialUrls = parseInitialAssetUrls(html);
const entries = walk(dist).map((full) => {
  const bytes = readFileSync(full);
  return {
    file: relative(dist, full).split(sep).join('/'),
    rawBytes: bytes.length,
    gzipBytes: gzipSize(bytes),
  };
});

const result = evaluateBudget({ entries, initialUrls, budgets: DEFAULT_BUDGETS });
const { totals } = result;

console.log(`[budget] JS inicial: ${totals.initialGzipKb} kB gz (${totals.initialRawKb} kB) — orçamento ${DEFAULT_BUDGETS.initialGzipKb} kB gz`);
console.log(`[budget] Maior chunk: ${totals.largestChunkFile} — ${totals.largestChunkGzipKb} kB gz — orçamento ${DEFAULT_BUDGETS.largestChunkGzipKb} kB gz`);
console.log(`[budget] JS total: ${totals.totalGzipKb} kB gz (${totals.totalRawKb} kB, ${totals.files} arquivos) — orçamento ${DEFAULT_BUDGETS.totalJsGzipKb} kB gz`);

if (totals.initialGzipKb > DEFAULT_BUDGETS.initialGzipKb * 0.9) {
  console.warn('[budget] Aviso: o JS inicial está a menos de 10% do limite.');
}
if (!result.ok) {
  console.error('[budget] Orçamento estourado:');
  for (const failure of result.failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('[budget] Dentro do orçamento.');
