import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryGame } from './MemoryGame';
import { MathGame } from './MathGame';
import { ReflexGame } from './ReflexGame';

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
