import { describe, expect, it } from 'vitest';
import { applyDensity, firstName, greetingFor, greetingLine, initialsFrom, parseIdentity } from './identity';

const morning = new Date(2026, 11, 19, 8, 0, 0);
const afternoon = new Date(2026, 11, 19, 15, 0, 0);
const night = new Date(2026, 11, 19, 22, 0, 0);

describe('identidade · leitura das preferências', () => {
  it('funciona sem nada configurado', () => {
    const identity = parseIdentity({});
    expect(identity.name).toBe('');
    expect(identity.avatar).toBe('🌱');
    expect(identity.tone).toBe('auto');
    expect(identity.density).toBe('comfortable');
    expect(identity.onboarded).toBe(false);
  });

  it('lê avatar, tom e densidade válidos', () => {
    const identity = parseIdentity({
      user_name: '  Ana Paula ', user_tagline: 'um bloco por vez', user_avatar: '🦉',
      greeting_tone: 'leve', ui_density: 'compact', profile_onboarded: 'true',
    });
    expect(identity.name).toBe('Ana Paula');
    expect(identity.avatar).toBe('🦉');
    expect(identity.tone).toBe('leve');
    expect(identity.density).toBe('compact');
    expect(identity.onboarded).toBe(true);
  });

  it('cai no padrão quando o valor é desconhecido', () => {
    const identity = parseIdentity({ greeting_tone: 'irônico', ui_density: 'gigante' });
    expect(identity.tone).toBe('auto');
    expect(identity.density).toBe('comfortable');
  });
});

describe('identidade · saudação', () => {
  it('mantém o clássico por horário', () => {
    expect(greetingFor('auto', morning)).toBe('Bom dia');
    expect(greetingFor('auto', afternoon)).toBe('Boa tarde');
    expect(greetingFor('auto', night)).toBe('Boa noite');
  });

  it('tem versões direta e leve', () => {
    expect(greetingFor('direto', morning)).toBe('Oi');
    expect(greetingFor('direto', night)).toBe('Boa noite');
    expect(greetingFor('leve', afternoon)).toContain('no seu ritmo');
  });

  it('inclui só o primeiro nome quando existe', () => {
    const base = parseIdentity({ user_name: 'Ana Paula', greeting_tone: 'auto' });
    expect(greetingLine(base, morning)).toBe('Bom dia, Ana');
    expect(greetingLine(parseIdentity({}), morning)).toBe('Bom dia');
    expect(firstName('  ')).toBe('');
  });
});

describe('identidade · iniciais e densidade', () => {
  it('gera iniciais curtas', () => {
    expect(initialsFrom('Ana Paula Souza')).toBe('AS');
    expect(initialsFrom('Ana')).toBe('AN');
    expect(initialsFrom('')).toBe('CR');
  });

  it('aplica a densidade no elemento raiz', () => {
    applyDensity('compact');
    expect(document.documentElement.dataset.density).toBe('compact');
    applyDensity('comfortable');
    expect(document.documentElement.dataset.density).toBe('comfortable');
  });
});
