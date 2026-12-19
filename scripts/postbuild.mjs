#!/usr/bin/env node
/**
 * Pós-build para GitHub Pages.
 *
 * 1. Copia dist/index.html para dist/404.html — o Pages não reescreve rotas;
 *    sem isso, recarregar /Projeto-Padr-o/tarefas mostraria a página 404 padrão.
 * 2. Cria dist/.nojekyll para o Pages não ignorar arquivos/pastas com underline.
 * 3. Confere se os assets referenciados no HTML existem (falha cedo se o base
 *    estiver errado, em vez de publicar um site quebrado).
 */
import { existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';

const dist = join(process.cwd(), 'dist');
const indexPath = join(dist, 'index.html');

if (!existsSync(indexPath)) {
  console.error('[postbuild] dist/index.html não encontrado. Rode `vite build` antes.');
  process.exit(1);
}

const html = readFileSync(indexPath, 'utf8');

if (!html.includes('id="root"')) {
  console.error('[postbuild] index.html sem <div id="root">. Abortando.');
  process.exit(1);
}

const referencia404 = readFileSync(indexPath, 'utf8').replace(
  '<title>',
  '<!-- Fallback de SPA para GitHub Pages (gerado por scripts/postbuild.mjs) -->\n    <title>',
);
writeFileSync(join(dist, '404.html'), referencia404, 'utf8');
writeFileSync(join(dist, '.nojekyll'), '', 'utf8');

// Validação: todo src/href absoluto do HTML precisa existir no dist.
const refs = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]).filter((p) => !p.endsWith('/'));
const faltando = refs.filter((p) => {
  const rel = p.replace(/^\//, '');
  // remove o primeiro segmento (base) quando ele existir
  const semBase = rel.split('/').slice(1).join('/');
  return !existsSync(join(dist, rel)) && !(semBase && existsSync(join(dist, semBase)));
});

if (faltando.length > 0) {
  console.error('[postbuild] Assets referenciados e ausentes no dist:\n  ' + faltando.join('\n  '));
  process.exit(1);
}

const kb = (p) => Math.round(statSync(p).size / 1024);
console.log(`[postbuild] 404.html (${kb(join(dist, '404.html'))} kB) + .nojekyll criados.`);
console.log(`[postbuild] ${refs.length} asset(s) do index.html verificados.`);
void dirname;
