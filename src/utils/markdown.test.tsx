import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MarkdownView, normalizedTitles } from './markdown';

describe('MarkdownView', () => {
  it('renderiza títulos, listas com caixas, citação e código sem interpretar HTML', () => {
    const content = [
      '# Título',
      '',
      '- [x] Feito',
      '- [ ] Pendente',
      '',
      '> citação **forte**',
      '',
      '```js',
      'const a = 1 < 2;',
      '```',
      '<script>alert(1)</script>',
    ].join('\n');
    const { container } = render(<MarkdownView content={content} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Título' })).toBeInTheDocument();
    expect(screen.getByText('Feito')).toBeInTheDocument();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toBeChecked();
    expect(boxes[1]).not.toBeChecked();
    expect(container.querySelector('blockquote')?.textContent).toContain('citação forte');
    expect(container.querySelector('strong')?.textContent).toBe('forte');
    expect(container.querySelector('pre code')?.textContent).toContain('const a = 1 < 2;');
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
  });

  it('transforma wikilinks em botões e avisa quando a anotação não existe', () => {
    const onWikiClick = vi.fn();
    const notes = [{ title: 'Célula' }];
    render(
      <MarkdownView
        content="Ver [[Célula|a célula]] e [[Fotossíntese]]."
        existingTitles={normalizedTitles(notes)}
        onWikiClick={onWikiClick}
      />,
    );
    const existing = screen.getByRole('button', { name: 'a célula' });
    const missing = screen.getByRole('button', { name: 'Fotossíntese' });
    expect(existing.className).toContain('wiki-link');
    expect(existing.className).not.toContain('missing');
    expect(missing.className).toContain('wiki-link-missing');
    fireEvent.click(existing);
    fireEvent.click(missing);
    expect(onWikiClick).toHaveBeenNthCalledWith(1, 'Célula', true);
    expect(onWikiClick).toHaveBeenNthCalledWith(2, 'Fotossíntese', false);
  });

  it('mantém links seguros e ignora URLs perigosas', () => {
    render(<MarkdownView content="[site](https://exemplo.com) e [mau](javascript:alert(1)) e [[Célula]]" />);
    const good = screen.getByRole('link', { name: 'site' });
    expect(good).toHaveAttribute('href', 'https://exemplo.com');
    expect(good).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'mau' })).toBeNull();
    expect(screen.getByText('mau')).toBeInTheDocument();
    expect(screen.getByText('Célula')).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há conteúdo', () => {
    render(<MarkdownView content="   " />);
    expect(screen.getByText(/Nada para pré-visualizar/)).toBeInTheDocument();
  });
});
