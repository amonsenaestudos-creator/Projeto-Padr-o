import { describe, expect, it } from 'vitest';
import {
  applyBackground, applyDensity, applyUiStyle, cleanName, firstName, greetingFor, greetingLine, initialsFrom, normalizeAvatar, parseIdentity,
} from './identity';

const morning = new Date(2026, 11, 19, 8, 0, 0);
const afternoon = new Date(2026, 11, 19, 15, 0, 0);
const night = new Date(2026, 11, 19, 22, 0, 0);

describe('identidade · leitura das preferências', () => {
  it('funciona sem nada configurado', () => {
    const identity = parseIdentity({});
    expect(identity.name).toBe('');
    expect(identity.avatar).toBe('leaf');
    expect(identity.tone).toBe('auto');
    expect(identity.density).toBe('comfortable');
    expect(identity.onboarded).toBe(false);
  });

  it('lê avatar, tom e densidade válidos', () => {
    const identity = parseIdentity({
      user_name: '  Ana Paula ', user_tagline: 'um bloco por vez', user_avatar: 'moon',
      greeting_tone: 'leve', ui_density: 'compact', profile_onboarded: 'true',
    });
    expect(identity.name).toBe('Ana Paula');
    expect(identity.avatar).toBe('moon');
    expect(identity.tone).toBe('leve');
    expect(identity.density).toBe('compact');
    expect(identity.onboarded).toBe(true);
  });

  it('cai no padrão quando o valor é desconhecido', () => {
    const identity = parseIdentity({ greeting_tone: 'irônico', ui_density: 'gigante', ui_style: 'neon' });
    expect(identity.tone).toBe('auto');
    expect(identity.density).toBe('comfortable');
    expect(identity.style).toBe('aurora');
  });

  it('lê o nome do espaço, do assistente e o fundo', () => {
    const identity = parseIdentity({
      workspace_name: '  Meu cantinho ', assistant_name: 'Bia', ui_bg: 'grid',
    });
    expect(identity.workspaceName).toBe('Meu cantinho');
    expect(identity.assistantName).toBe('Bia');
    expect(identity.background).toBe('grid');
  });

  it('cai no fundo aurora quando o valor é desconhecido', () => {
    expect(parseIdentity({ ui_bg: 'neon' }).background).toBe('aurora');
    expect(parseIdentity({}).workspaceName).toBe('');
  });

  it('limpa espaços repetidos e limita o tamanho dos nomes', () => {
    expect(cleanName('  Ana   Paula  ')).toBe('Ana Paula');
    expect(cleanName('x'.repeat(80), 60)).toHaveLength(60);
    const identity = parseIdentity({ user_name: '  Ana   Paula  ', workspace_name: '   ', assistant_name: '  Bia  ' });
    expect(identity.name).toBe('Ana Paula');
    expect(identity.workspaceName).toBe('');
    expect(identity.assistantName).toBe('Bia');
    expect(greetingLine(identity, morning)).toBe('Bom dia, Ana');
  });

  it('aplica o fundo no elemento raiz', () => {
    applyBackground('plain');
    expect(document.documentElement.dataset.bg).toBe('plain');
    applyBackground('aurora');
    expect(document.documentElement.dataset.bg).toBe('aurora');
  });

  it('respeita o estilo visual sereno', () => {
    const identity = parseIdentity({ ui_style: 'calm' });
    expect(identity.style).toBe('calm');
    applyUiStyle(identity.style);
    expect(document.documentElement.dataset.style).toBe('calm');
    applyUiStyle('aurora');
    expect(document.documentElement.dataset.style).toBe('aurora');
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

describe('identidade · avatar', () => {
  it('converte emoji antigo para a chave equivalente', () => {
    expect(normalizeAvatar('🌱')).toBe('leaf');
    expect(normalizeAvatar('💻')).toBe('code');
    expect(normalizeAvatar('🦉')).toBe('moon');
    expect(normalizeAvatar('🏋️')).toBe('dumbbell');
  });

  it('mantém chaves válidas e cai no padrão para lixo', () => {
    expect(normalizeAvatar('gamepad')).toBe('gamepad');
    expect(normalizeAvatar('')).toBe('leaf');
    expect(normalizeAvatar('coisa-estranha')).toBe('leaf');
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
