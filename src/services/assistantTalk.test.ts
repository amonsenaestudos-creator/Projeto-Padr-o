import { describe, expect, it } from 'vitest';
import { detectTalk, expandSlang, stripSoftening, talkReply } from './assistantTalk';
import { answerQuestion, detectIntent, normalize, type AssistantSnapshot } from './assistant';

const emptySnapshot: AssistantSnapshot = {
  tasks: [], events: [], subjects: [], assignments: [], habits: [], notes: [],
  projects: [], finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [],
  today: '2026-03-10',
};

describe('gírias e abreviações', () => {
  it('troca abreviação de celular por palavra inteira', () => {
    expect(normalize('vc viu?')).toBe('voce viu?');
    expect(normalize('hj tem prova')).toBe('hoje tem prova');
    expect(normalize('tô cansado')).toBe('estou cansado');
    expect(normalize('kd a prova?')).toBe('onde esta a prova?');
    expect(normalize('vlw, mano')).toBe('obrigado,');
  });

  it('mantém acento e pontuação fora do dicionário', () => {
    expect(expandSlang('estudar')).toBe('estudar');
    expect(expandSlang('pão de queijo')).toBe('pão de queijo');
  });

  it('tira o amaciante do começo do comando', () => {
    expect(stripSoftening('bora adicionar comprar pão')).toBe('adicionar comprar pão');
    expect(stripSoftening('quero marcar academia')).toBe('marcar academia');
    expect(stripSoftening('por favor, adiar resumo')).toBe('adiar resumo');
    expect(stripSoftening('lavar louça')).toBe('lavar louça');
  });
});

describe('conversa fiada', () => {
  it('reconhece saudação, humor e travamento', () => {
    expect(detectTalk('oi, tudo bem?')).toBe('greet');
    expect(detectTalk('bom dia')).toBe('greet_morning');
    expect(detectTalk('tudo bem?')).toBe('greet');
    expect(detectTalk('estou mal hoje')).toBe('mood_bad');
    expect(detectTalk('estou cansado')).toBe('tired');
    expect(detectTalk('nao sei por onde comecar')).toBe('stuck');
    expect(detectTalk('socorro, muita coisa')).toBe('overwhelmed');
  });

  it('reconhece perguntas sobre o próprio assistente', () => {
    expect(detectTalk('quem e voce')).toBe('about');
    expect(detectTalk('o que voce sabe fazer')).toBe('capabilities');
    expect(detectTalk('como voce funciona')).toBe('about');
  });

  it('reconhece gratidão, despedida e confirmação curta', () => {
    expect(detectTalk('valeu')).toBe('thanks');
    expect(detectTalk('tchau')).toBe('bye');
    expect(detectTalk('sim')).toBe('affirm');
    expect(detectTalk('nao')).toBe('deny');
  });

  it('não trata pergunta de trabalho como conversa fiada', () => {
    expect(detectTalk('quais tarefas estao atrasadas')).toBeNull();
    expect(detectTalk('bom dia, o que tenho hoje?')).toBeNull();
    expect(detectTalk('quanto gastei este mes')).toBeNull();
  });
});

describe('respostas de conversa', () => {
  const ctx = {
    pending: 4, todayTasks: 2, overdue: 1, events: 1, habitsDone: 1, habitsTotal: 3,
    nextTask: 'Estudar cálculo', hour: 8,
  };

  it('cumprimenta usando os dados reais do dia', () => {
    const text = talkReply('greet_morning', ctx);
    expect(text).toContain('Bom dia');
    expect(text).toContain('2 tarefas para hoje');
    expect(text).toContain('Estudar cálculo');
  });

  it('não promete ser um modelo de linguagem', () => {
    const text = talkReply('about', ctx);
    expect(text).toContain('regras');
    expect(text).toContain('não');
    expect(text.toLowerCase()).not.toContain('modelo de linguagem gigante');
  });

  it('dá saída prática quando a pessoa está sobrecarregada', () => {
    const text = talkReply('overwhelmed', ctx);
    expect(text).toMatch(/organizar meu dia/);
    expect(text).toContain('1 atrasada');
  });
});

describe('assistente com gíria', () => {
  it('entende comando com “bora” e abreviação', () => {
    expect(detectIntent('bora marcar hábito academia')).toBe('toggle_habit');
    expect(detectIntent('vlw')).toBe('smalltalk');
    expect(detectIntent('tô perdido')).toBe('smalltalk');
  });

  it('responde conversa com dados do aparelho', () => {
    const snapshot: AssistantSnapshot = {
      ...emptySnapshot,
      tasks: [{
        id: 't1', title: 'Entregar relatório', description: '', dueDate: '2026-03-08', dueTime: null,
        priority: 'high', category: 'estudos', status: 'pending', estimatedMinutes: null, repeatRule: null,
        repeatDays: null, reminderMinutes: null, projectId: null, subjectId: null, createdAt: '2026-03-01', updatedAt: '2026-03-01',
        completedAt: null, subtasks: [],
      } as unknown as AssistantSnapshot['tasks'][number]],
    };
    const reply = answerQuestion('tô perdido', snapshot);
    expect(reply.text.length).toBeGreaterThan(20);
    expect(reply.text).toContain('Entregar relatório');
    expect(reply.intent).toBe('smalltalk');
  });

  it('responde “o que você faz” listando capacidades', () => {
    const reply = answerQuestion('o que você faz?', emptySnapshot);
    expect(reply.text).toContain('Respondo');
    expect(reply.text).toContain('prévia');
  });
});
