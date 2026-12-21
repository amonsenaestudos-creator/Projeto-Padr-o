/**
 * Operações de texto do editor de anotações (barra de formatação,
 * autocompletar de wikilinks). Funções puras para testar sem DOM.
 */

export interface TextEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Envolve a seleção com marcadores (negrito, itálico, código…) ou remove se já estiver envolvida. */
export function wrapSelection(value: string, start: number, end: number, before: string, after = before): TextEdit {
  const s = clamp(start, 0, value.length);
  const e = clamp(end, s, value.length);
  const selected = value.slice(s, e);
  const alreadyWrapped = s >= before.length && value.slice(s - before.length, s) === before && value.slice(e, e + after.length) === after;
  if (alreadyWrapped) {
    const next = value.slice(0, s - before.length) + selected + value.slice(e + after.length);
    return { value: next, selectionStart: s - before.length, selectionEnd: e - before.length };
  }
  const next = value.slice(0, s) + before + selected + after + value.slice(e);
  return { value: next, selectionStart: s + before.length, selectionEnd: e + before.length };
}

const ORDERED_RE = /^\d+[.)]\s+/;

/**
 * Alterna um prefixo no começo das linhas tocadas pela seleção
 * (ex.: `## `, `- `, `- [ ] `, `> `, `1. `). Se todas as linhas não vazias já
 * têm o prefixo, ele é removido; senão, é aplicado em todas.
 */
export function toggleLinePrefix(value: string, start: number, end: number, prefix: string): TextEdit {
  const s = clamp(start, 0, value.length);
  const e = clamp(end, s, value.length);
  const blockStart = value.lastIndexOf('\n', s - 1) + 1;
  let blockEnd = value.indexOf('\n', e);
  if (blockEnd === -1) blockEnd = value.length;
  // Se a seleção termina exatamente no começo de uma linha, não inclui essa linha.
  if (e > s && value[e - 1] === '\n') blockEnd = e - 1;
  const block = value.slice(blockStart, blockEnd);
  const lines = block.split('\n');
  const isOrdered = prefix === '1. ';
  const matcher = isOrdered ? ORDERED_RE : null;
  const hasPrefix = (line: string) => (matcher ? matcher.test(line) : line.startsWith(prefix));
  const nonEmpty = lines.filter((line) => line.trim().length > 0);
  const allHave = nonEmpty.length > 0 && nonEmpty.every(hasPrefix);

  const nextLines = lines.map((line) => {
    if (allHave) {
      if (matcher) return line.replace(matcher, '');
      return line.startsWith(prefix) ? line.slice(prefix.length) : line;
    }
    if (line.trim().length === 0) return line;
    if (isOrdered) {
      return matcher!.test(line) ? line : `1. ${line}`;
    }
    return line.startsWith(prefix) ? line : `${prefix}${line}`;
  });

  // Reordena listas numeradas quando o prefixo é aplicado.
  if (isOrdered && !allHave) {
    let counter = 1;
    for (let i = 0; i < nextLines.length; i += 1) {
      const line = nextLines[i] ?? '';
      if (line.trim().length > 0) {
        nextLines[i] = line.replace(/^\d+[.)]\s+/, `${counter}. `);
        counter += 1;
      }
    }
  }

  const nextBlock = nextLines.join('\n');
  const next = value.slice(0, blockStart) + nextBlock + value.slice(blockEnd);
  return {
    value: next,
    selectionStart: blockStart,
    selectionEnd: blockStart + nextBlock.length,
  };
}

export interface WikiQuery {
  /** Índice onde começa o `[[` ainda aberto. */
  start: number;
  /** Texto digitado depois de `[[` até o cursor. */
  query: string;
}

/** Detecta um `[[` aberto imediatamente antes do cursor (para autocompletar). */
export function getWikiQuery(value: string, caret: number): WikiQuery | null {
  const before = value.slice(0, clamp(caret, 0, value.length));
  const start = before.lastIndexOf('[[');
  if (start === -1) return null;
  const between = before.slice(start + 2);
  if (/[[\]\n]/.test(between)) return null;
  return { start, query: between };
}

/** Substitui o `[[consulta` aberto por `[[Título]]` e posiciona o cursor depois. */
export function completeWikiLink(value: string, caret: number, title: string): TextEdit {
  const c = clamp(caret, 0, value.length);
  const open = getWikiQuery(value, c);
  if (!open) return { value, selectionStart: c, selectionEnd: c };
  const insertion = `[[${title}]]`;
  const next = value.slice(0, open.start) + insertion + value.slice(c);
  const cursor = open.start + insertion.length;
  return { value: next, selectionStart: cursor, selectionEnd: cursor };
}

/** Filtra anotações candidatas para o autocompletar de `[[`. */
export function wikiSuggestions<T extends { title: string }>(notes: T[], query: string, excludeId?: string, limit = 6): T[] {
  const q = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return notes
    .filter((note) => (excludeId ? (note as { id?: string }).id !== excludeId : true))
    .map((note) => {
      const title = note.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const score = !q ? 2 : title === q ? 0 : title.startsWith(q) ? 1 : title.includes(q) ? 2 : -1;
      return { note, score };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score || a.note.title.localeCompare(b.note.title, 'pt-BR'))
    .slice(0, limit)
    .map((entry) => entry.note);
}
