import { describe, expect, it } from 'vitest';
import { completeWikiLink, getWikiQuery, toggleLinePrefix, wikiSuggestions, wrapSelection } from './noteEditor';

describe('editor de anotações', () => {
  it('envolve e desfaz negrito na seleção', () => {
    const bold = wrapSelection('texto importante', 6, 16, '**');
    expect(bold.value).toBe('texto **importante**');
    expect(bold.selectionStart).toBe(8);
    expect(bold.selectionEnd).toBe(18);
    const back = wrapSelection(bold.value, bold.selectionStart, bold.selectionEnd, '**');
    expect(back.value).toBe('texto importante');
    expect(back.selectionStart).toBe(6);
    expect(back.selectionEnd).toBe(16);
  });

  it('envolve seleção vazia deixando o cursor dentro dos marcadores', () => {
    const result = wrapSelection('abc', 1, 1, '`');
    expect(result.value).toBe('a``bc');
    expect(result.selectionStart).toBe(2);
    expect(result.selectionEnd).toBe(2);
  });

  it('alterna prefixos de lista e título nas linhas selecionadas', () => {
    const value = 'primeira\nsegunda';
    const list = toggleLinePrefix(value, 0, value.length, '- ');
    expect(list.value).toBe('- primeira\n- segunda');
    const back = toggleLinePrefix(list.value, list.selectionStart, list.selectionEnd, '- ');
    expect(back.value).toBe('primeira\nsegunda');
    const heading = toggleLinePrefix('ideia', 0, 5, '## ');
    expect(heading.value).toBe('## ideia');
    const tasks = toggleLinePrefix('a\nb', 0, 3, '- [ ] ');
    expect(tasks.value).toBe('- [ ] a\n- [ ] b');
  });

  it('numera lista ordenada ao aplicar e remove ao repetir', () => {
    const ordered = toggleLinePrefix('um\ndois\ntrês', 0, 11, '1. ');
    expect(ordered.value).toBe('1. um\n2. dois\n3. três');
    const plain = toggleLinePrefix(ordered.value, ordered.selectionStart, ordered.selectionEnd, '1. ');
    expect(plain.value).toBe('um\ndois\ntrês');
  });

  it('detecta [[ aberto, completa com o título e ignora quando já fechou', () => {
    const value = 'Ver [[Cel';
    expect(getWikiQuery(value, value.length)).toEqual({ start: 4, query: 'Cel' });
    const edit = completeWikiLink(value, value.length, 'Célula');
    expect(edit.value).toBe('Ver [[Célula]]');
    expect(edit.selectionStart).toBe(edit.value.length);
    expect(getWikiQuery('Ver [[Célula]] e', 15)).toBeNull();
    expect(getWikiQuery('nada', 4)).toBeNull();
  });

  it('sugere anotações para o autocompletar, ignorando acentos e a própria nota', () => {
    const notes = [
      { id: 'a', title: 'Célula' }, { id: 'b', title: 'Celular' }, { id: 'c', title: 'Mitose' }, { id: 'd', title: 'Célula' },
    ];
    expect(wikiSuggestions(notes, 'cel', 'd').map((n) => n.id)).toEqual(['a', 'b']);
    expect(wikiSuggestions(notes, '', 'a', 2)).toHaveLength(2);
    expect(wikiSuggestions(notes, 'mit').map((n) => n.id)).toEqual(['c']);
    expect(wikiSuggestions(notes, 'xyz')).toEqual([]);
  });
});
