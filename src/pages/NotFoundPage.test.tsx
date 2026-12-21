import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotFoundPage } from './NotFoundPage';

describe('NotFoundPage', () => {
  it('mostra 404, o endereço tentado e caminhos de volta sem redirecionar', () => {
    render(
      <MemoryRouter initialEntries={['/rota-que-nao-existe?x=1']}>
        <NotFoundPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /saiu do ORBE/i })).toBeInTheDocument();
    expect(screen.getByText('/rota-que-nao-existe?x=1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voltar ao início/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Tarefas/i })).toHaveAttribute('href', '/tarefas');
  });

  it('abre a busca global e o assistente pelos botões', () => {
    const listener = vi.fn();
    window.addEventListener('search:open', listener);
    window.addEventListener('assistant:open', listener);
    render(
      <MemoryRouter initialEntries={['/nada']}>
        <NotFoundPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Buscar no app/i }));
    fireEvent.click(screen.getByRole('button', { name: /Perguntar ao ORBE/i }));
    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener('search:open', listener);
    window.removeEventListener('assistant:open', listener);
  });
});
