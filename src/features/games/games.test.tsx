import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryGame } from './MemoryGame';
import { MathGame } from './MathGame';
import { ReflexGame } from './ReflexGame';
import { SimonGame } from './SimonGame';
import { HangmanGame } from './HangmanGame';
import { AnagramGame } from './AnagramGame';

afterEach(() => {
  vi.useRealTimers();
});

describe('jogo da memória na tela', () => {
  it('mostra 16 cartas e conta a jogada depois de duas viradas', () => {
    const { container } = render(<MemoryGame best={null} onFinish={() => undefined} />);
    const cards = container.querySelectorAll('button[aria-label^="Carta"]');
    expect(cards).toHaveLength(16);

    fireEvent.click(cards[0] as HTMLElement);
    fireEvent.click(cards[1] as HTMLElement);
    expect(screen.getByText(/· 1 jogada/)).toBeTruthy();
  });

  it('anuncia o recorde salvo', () => {
    render(<MemoryGame best={{ moves: 14, seconds: 38.4 }} onFinish={() => undefined} />);
    expect(screen.getByText(/Seu recorde: 14 jogadas em 38,4 s/)).toBeTruthy();
  });
});

describe('jogo de cálculo na tela', () => {
  it('soma um acerto ao responder a conta certa', () => {
    render(<MathGame best={null} onFinish={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /Jogar 60 segundos/ }));

    const prompt = document.querySelector('.text-3xl')?.textContent?.trim() ?? '';
    const [left, op, right] = prompt.split(' ');
    const a = Number(left);
    const b = Number(right);
    const answer = op === '+' ? a + b : op === '−' ? a - b : a * b;
    fireEvent.click(screen.getByRole('button', { name: String(answer) }));

    expect(screen.getByText(/1 acerto · sequência 1/)).toBeTruthy();
  });
});

describe('jogo de reflexo na tela', () => {
  it('espera o sinal antes de liberar o toque', () => {
    vi.useFakeTimers();
    render(<ReflexGame best={null} onFinish={() => undefined} />);

    fireEvent.click(screen.getByRole('button', { name: /Toque para começar/ }));
    expect(screen.getByRole('button', { name: /Espere o verde/ })).toBeTruthy();

    act(() => { vi.advanceTimersByTime(3600); });
    expect(screen.getByRole('button', { name: /Toque agora/ })).toBeTruthy();
  });

  it('avisa quando o toque é antecipado', () => {
    vi.useFakeTimers();
    render(<ReflexGame best={null} onFinish={() => undefined} />);

    fireEvent.click(screen.getByRole('button', { name: /Toque para começar/ }));
    fireEvent.click(screen.getByRole('button', { name: /Espere o verde/ }));
    expect(screen.getByRole('button', { name: /Cedo demais/ })).toBeTruthy();
  });
});

describe('sequência, forca e anagrama', () => {
  it('mostra o padrão e libera a vez depois da exibição', () => {
    vi.useFakeTimers();
    render(<SimonGame best={2} onFinish={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(screen.getByText(/Olhe o padrão/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(4000); });
    expect(screen.getByText(/Sua vez/)).toBeTruthy();
  });

  it('tem as 26 letras e trava a letra já usada', () => {
    const { container } = render(<HangmanGame best={null} onFinish={() => undefined} />);
    const letters = container.querySelectorAll('button[aria-label^="Letra "]');
    expect(letters).toHaveLength(26);
    fireEvent.click(letters[0] as HTMLElement);
    expect((letters[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('diz que a palavra digitada está errada', () => {
    render(<AnagramGame best={null} onFinish={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /Jogar 60 segundos/ }));
    const input = screen.getByLabelText('Palavra que você acha que é');
    fireEvent.change(input, { target: { value: 'ZZZZZZ' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(screen.getByText(/Não é essa/)).toBeTruthy();
  });
});
