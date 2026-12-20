import { describe, expect, it } from 'vitest';
import {
  addGoal, exportProfile, parseGoals, parsePrivacy, parseProfile, parseProfileExport, removeGoal, serializeGoals, updateGoal,
  type PersonalGoal,
} from './profile';

const baseGoal: PersonalGoal = { id: 'g1', title: 'Ler 12 livros', target: 12, progress: 3, deadline: null, done: false };

describe('metas pessoais', () => {
  it('ignora lixo e limita tamanho', () => {
    expect(parseGoals('nada')).toEqual([]);
    expect(parseGoals(undefined)).toEqual([]);
    expect(parseGoals(JSON.stringify([{ title: '  ' }, null, 'x']))).toEqual([]);
  });

  it('normaliza progresso dentro da meta', () => {
    const [goal] = parseGoals(JSON.stringify([{ id: 'a', title: 'Correr', target: 10, progress: 99 }]));
    expect(goal?.target).toBe(10);
    expect(goal?.progress).toBe(10);
    expect(goal?.done).toBe(true);
  });

  it('adiciona, atualiza e remove', () => {
    const withGoal = addGoal([], { title: 'Estudar 20h', target: 20 }, 'g1');
    expect(withGoal).toHaveLength(1);
    expect(withGoal[0]?.progress).toBe(0);

    const advanced = updateGoal(withGoal, 'g1', { progress: 20 });
    expect(advanced[0]?.done).toBe(true);

    expect(removeGoal(advanced, 'g1')).toEqual([]);
  });

  it('não cria meta sem título', () => {
    expect(addGoal([], { title: '   ' }, 'x')).toEqual([]);
  });

  it('faz round-trip do JSON', () => {
    expect(parseGoals(serializeGoals([baseGoal]))).toEqual([baseGoal]);
  });
});

describe('perfil', () => {
  it('lê valores ausentes com segurança', () => {
    const profile = parseProfile({});
    expect(profile.nickname).toBe('');
    expect(profile.goals).toEqual([]);
    expect(profile.privacy).toEqual({ showStats: true, showActivity: true });
  });

  it('respeita privacidade desligada', () => {
    expect(parsePrivacy(JSON.stringify({ showStats: false, showActivity: false }))).toEqual({ showStats: false, showActivity: false });
    expect(parsePrivacy('quebrado')).toEqual({ showStats: true, showActivity: true });
  });
});

describe('exportar/importar perfil', () => {
  const exported = exportProfile({
    name: 'Ana', nickname: 'Aninha', bio: 'um bloco por vez', avatar: 'leaf',
    workspaceName: 'Meu canto', tagline: 'devagar e sempre',
    goals: [baseGoal], privacy: { showStats: true, showActivity: false }, now: '2026-12-20T10:00:00.000Z',
  });

  it('exporta só preferências', () => {
    const data = JSON.parse(exported);
    expect(data.kind).toBe('profile');
    expect(data.identity.nickname).toBe('Aninha');
    expect(data.goals).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain('tasks');
  });

  it('importa o que ele mesmo exportou', () => {
    const parsed = parseProfileExport(exported);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.name).toBe('Ana');
      expect(parsed.data.nickname).toBe('Aninha');
      expect(parsed.data.workspaceName).toBe('Meu canto');
      expect(parsed.data.privacy.showActivity).toBe(false);
      expect(parsed.data.goals[0]?.title).toBe('Ler 12 livros');
    }
  });

  it('recusa arquivos de outro tipo', () => {
    const wrong = parseProfileExport(JSON.stringify({ app: 'outro', kind: 'backup' }));
    expect(wrong.ok).toBe(false);
    expect(parseProfileExport('não é json').ok).toBe(false);
  });
});
