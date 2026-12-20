import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BootScreen } from './BootScreen';
import { BrandLogo, BrandMark } from './ui/BrandLogo';

describe('BrandMark', () => {
  it('é decorativa e não rouba foco do título', () => {
    const { container } = render(<BrandMark />);
    const mark = container.firstElementChild;
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('não usa placa de fundo: símbolo transparente e ponto central adaptável ao tema', () => {
    const { container } = render(<BrandMark />);
    const mark = container.firstElementChild as HTMLElement;
    // Sem quadrado escuro, raio ou sombra embutidos: o símbolo fica solto.
    expect(mark.style.background).toBe('');
    expect(mark.style.borderRadius).toBe('');
    expect(mark.style.boxShadow).toBe('');
    expect(mark.className).not.toContain('overflow-hidden');
    expect(mark.querySelector('[fill="#0d1411"]')).toBeNull();
    const circles = container.querySelectorAll('svg circle');
    expect(circles[1]).toHaveAttribute('fill', 'var(--text)');
  });

  it('mostra nome e assinatura quando há texto', () => {
    render(<BrandLogo name="ORBE" subtitle="Sua vida, conectada." />);
    expect(screen.getByText('ORBE')).toBeInTheDocument();
    expect(screen.getByText('Sua vida, conectada.')).toBeInTheDocument();
  });

  it('usa ORBE e a assinatura como padrão', () => {
    render(<BrandLogo />);
    expect(screen.getByText('ORBE')).toBeInTheDocument();
    expect(screen.getByText('Sua vida, conectada.')).toBeInTheDocument();
  });
});

describe('BootScreen', () => {
  it('mostra a etapa real em andamento e as concluídas', () => {
    render(<BootScreen stage={2} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Abrindo o seu dia' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando tarefas, projetos e capturas.');
    expect(screen.getByText('Banco local')).toBeInTheDocument();
    expect(screen.getByText('Preferências')).toBeInTheDocument();
    expect(screen.getAllByText('pronto')).toHaveLength(2);
    expect(screen.getByText('agora')).toBeInTheDocument();
  });

  it('explica a demora sem prometer tempo que não sabe', () => {
    render(<BootScreen stage={1} slow />);
    expect(screen.getByText('Está demorando mais que o normal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recarregar a página' })).toBeInTheDocument();
  });
});
