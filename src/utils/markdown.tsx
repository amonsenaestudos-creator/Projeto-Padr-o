import type { ReactNode } from 'react';
import { normalizeTitle } from '@/services/knowledge';
import { cn } from '@/utils/date';

/**
 * Renderizador de Markdown leve e seguro para as anotações.
 *
 * Não usa `dangerouslySetInnerHTML`: tudo vira elementos React, então HTML
 * escrito na nota aparece como texto. Suporta títulos, listas (com caixas),
 * citações, código, links http(s)/mailto, negrito, itálico, riscado e
 * wikilinks `[[Título]]` / `[[Título|apelido]]`.
 */

export interface MarkdownViewProps {
  content: string;
  className?: string;
  /** Títulos existentes (já normalizados) para diferenciar wikilinks resolvidos. */
  existingTitles?: Set<string>;
  onWikiClick?: (title: string, exists: boolean) => void;
}

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

const INLINE_RE = new RegExp(
  [
    '(`[^`\\n]+`)', // 1 código
    '(\\[\\[[^[\\]\\n]+\\]\\])', // 2 wikilink
    '(\\[[^\\]\\n]+\\]\\([^)\\s]+\\))', // 3 link markdown
    '(\\*\\*[^*\\n]+\\*\\*)', // 4 negrito
    '((?<![A-Za-z0-9])__[^_\\n]+__(?![A-Za-z0-9]))', // 5 negrito com _
    '(\\*[^*\\n]+\\*)', // 6 itálico
    '((?<![A-Za-z0-9])_[^_\\n]+_(?![A-Za-z0-9]))', // 7 itálico com _
    '(~~[^~\\n]+~~)', // 8 riscado
  ].join('|'),
  'g',
);

function renderInline(text: string, existingTitles: Set<string> | undefined, onWikiClick: MarkdownViewProps['onWikiClick'], keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let index = 0;
  let guard = 0;
  while (rest && guard < 400) {
    guard += 1;
    INLINE_RE.lastIndex = 0;
    const match = INLINE_RE.exec(rest);
    if (!match || match[0].length === 0) {
      out.push(rest);
      break;
    }
    if (match.index > 0) out.push(rest.slice(0, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    index += 1;

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      out.push(<code key={key} className="md-inline-code">{token.slice(1, -1)}</code>);
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2);
      const [rawTarget, ...restParts] = inner.split('|');
      const target = (rawTarget ?? '').split('#')[0]?.trim() ?? '';
      const alias = restParts.join('|').trim();
      const label = alias || target || inner;
      const exists = Boolean(existingTitles?.has(normalizeTitle(target)));
      if (onWikiClick && target) {
        out.push(
          <button
            key={key}
            type="button"
            className={cn('wiki-link', !exists && 'wiki-link-missing')}
            title={exists ? `Abrir anotação “${target}”` : `Criar anotação “${target}”`}
            onClick={() => onWikiClick(target, exists)}
          >
            {label}
          </button>,
        );
      } else {
        out.push(<span key={key} className={cn('wiki-link', !exists && 'wiki-link-missing')}>{label}</span>);
      }
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const label = link?.[1] ?? token;
      const url = link?.[2] ?? '';
      if (SAFE_URL.test(url)) {
        out.push(
          <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="md-link">
            {renderInline(label, existingTitles, onWikiClick, `${key}-l`)}
          </a>,
        );
      } else {
        out.push(<span key={key}>{label}</span>);
      }
    } else if (token.startsWith('**') || token.startsWith('__')) {
      out.push(<strong key={key}>{renderInline(token.slice(2, -2), existingTitles, onWikiClick, `${key}-b`)}</strong>);
    } else if (token.startsWith('~~')) {
      out.push(<del key={key}>{renderInline(token.slice(2, -2), existingTitles, onWikiClick, `${key}-s`)}</del>);
    } else if (token.startsWith('*') || token.startsWith('_')) {
      out.push(<em key={key}>{renderInline(token.slice(1, -1), existingTitles, onWikiClick, `${key}-i`)}</em>);
    } else {
      out.push(token);
    }
    rest = rest.slice(match.index + token.length);
  }
  return out;
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const UL_RE = /^\s*[-*+]\s+/;
const OL_RE = /^\s*\d+[.)]\s+/;
const QUOTE_RE = /^\s*>\s?/;
const FENCE_RE = /^\s*```/;

function isBlockStart(line: string): boolean {
  return FENCE_RE.test(line) || HEADING_RE.test(line) || HR_RE.test(line) || UL_RE.test(line) || OL_RE.test(line) || QUOTE_RE.test(line);
}

/** Renderiza o conteúdo Markdown em blocos. */
export function MarkdownView({ content, className, existingTitles, onWikiClick }: MarkdownViewProps) {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;
  const nextKey = () => `md-${blockKey++}`;
  const inline = (text: string) => renderInline(text, existingTitles, onWikiClick, nextKey());

  while (i < lines.length) {
    const line = lines[i] ?? '';

    if (!line.trim()) { i += 1; continue; }

    // Código cercado
    if (FENCE_RE.test(line)) {
      const lang = line.replace(FENCE_RE, '').trim();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE_RE.test(lines[i] ?? '')) { code.push(lines[i] ?? ''); i += 1; }
      i += 1; // fecha
      blocks.push(
        <pre key={nextKey()} className="md-code" data-lang={lang || undefined}>
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    const heading = HEADING_RE.exec(line);
    if (heading) {
      const level = Math.min(4, (heading[1] ?? '#').length);
      const Tag = (['h3', 'h4', 'h5', 'h6'] as const)[level - 1] ?? 'h6';
      blocks.push(<Tag key={nextKey()} className={`md-h md-h${level}`}>{inline(heading[2] ?? '')}</Tag>);
      i += 1;
      continue;
    }

    if (HR_RE.test(line)) {
      blocks.push(<hr key={nextKey()} className="md-hr" />);
      i += 1;
      continue;
    }

    // Citação
    if (QUOTE_RE.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && QUOTE_RE.test(lines[i] ?? '')) { quote.push((lines[i] ?? '').replace(QUOTE_RE, '')); i += 1; }
      blocks.push(
        <blockquote key={nextKey()} className="md-quote">
          {quote.map((q, qi) => <p key={qi}>{inline(q)}</p>)}
        </blockquote>,
      );
      continue;
    }

    // Lista com marcadores (inclui caixas de tarefa)
    if (UL_RE.test(line)) {
      const items: Array<{ text: string; task: boolean; done: boolean }> = [];
      while (i < lines.length && UL_RE.test(lines[i] ?? '')) {
        let text = (lines[i] ?? '').replace(UL_RE, '');
        const task = /^\[([ xX])\]\s+/.exec(text);
        if (task) text = text.slice(task[0].length);
        items.push({ text, task: Boolean(task), done: task?.[1]?.toLowerCase() === 'x' });
        i += 1;
      }
      const allTasks = items.every((item) => item.task);
      blocks.push(
        <ul key={nextKey()} className={cn('md-list', allTasks && 'md-task-list')}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className={cn(item.task && 'md-task-item', item.done && 'md-task-done')}>
              {item.task && (
                <input type="checkbox" checked={item.done} readOnly disabled aria-label={item.done ? 'Concluído' : 'Pendente'} tabIndex={-1} />
              )}
              <span>{inline(item.text)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Lista numerada
    if (OL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length && OL_RE.test(lines[i] ?? '')) { items.push((lines[i] ?? '').replace(OL_RE, '')); i += 1; }
      blocks.push(
        <ol key={nextKey()} className="md-list md-ol">
          {items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>)}
        </ol>,
      );
      continue;
    }

    // Parágrafo: linhas seguidas até um bloco novo ou linha em branco
    const para: string[] = [line];
    i += 1;
    while (i < lines.length && (lines[i] ?? '').trim() && !isBlockStart(lines[i] ?? '')) {
      para.push(lines[i] ?? '');
      i += 1;
    }
    blocks.push(
      <p key={nextKey()} className="md-p">
        {para.map((part, partIndex) => (
          <span key={partIndex}>
            {partIndex > 0 && <br />}
            {inline(part)}
          </span>
        ))}
      </p>,
    );
  }

  return (
    <div className={cn('markdown-body', className)} data-testid="markdown-view">
      {content.trim() ? blocks : <p className="md-empty">Nada para pré-visualizar ainda. Escreva algo à esquerda.</p>}
    </div>
  );
}

/** Lista de títulos de anotações já normalizados (para o preview de wikilinks). */
export function normalizedTitles(notes: Array<{ title: string }>): Set<string> {
  return new Set(notes.map((note) => normalizeTitle(note.title)).filter(Boolean));
}
