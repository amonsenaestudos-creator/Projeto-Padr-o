import { describe, expect, it } from 'vitest';
import { buildSearchUrl, normalizeBooks } from './openLibrary';

describe('Open Library · busca', () => {
  it('monta a URL com o termo e os campos necessários', () => {
    const url = buildSearchUrl('torto arado');
    expect(url).toContain('q=torto+arado');
    expect(url).toContain('fields=');
    expect(url).toContain('limit=6');
  });

  it('limita o número de resultados pedidos', () => {
    expect(buildSearchUrl('x', 999)).toContain('limit=20');
    expect(buildSearchUrl('x', 0)).toContain('limit=1');
  });

  it('normaliza a resposta e ignora registros sem título', () => {
    const books = normalizeBooks({
      docs: [
        { key: '/works/OL1W', title: ' Torto Arado ', author_name: ['Itamar Vieira Junior'], first_publish_year: 2019, cover_i: 123 },
        { key: '/works/OL2W', title: '' },
        null,
        { title: 'Sem capa', author_name: [1, 'Autor Válido'] },
      ],
    });
    expect(books).toHaveLength(2);
    expect(books[0]).toMatchObject({ title: 'Torto Arado', authors: ['Itamar Vieira Junior'], year: 2019 });
    expect(books[0]?.coverUrl).toContain('/123-M.jpg');
    expect(books[0]?.pageUrl).toBe('https://openlibrary.org/works/OL1W');
    expect(books[1]).toMatchObject({ title: 'Sem capa', authors: ['Autor Válido'], year: null, coverUrl: null });
    expect(books[1]?.pageUrl).toContain('/search?q=');
  });

  it('aceita resposta inesperada sem quebrar', () => {
    expect(normalizeBooks(null)).toEqual([]);
    expect(normalizeBooks({ docs: 'nada' })).toEqual([]);
  });
});
