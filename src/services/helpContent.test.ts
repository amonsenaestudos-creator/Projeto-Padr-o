import { describe, expect, it } from 'vitest';
import { HELP_FAQ, HELP_TOPICS, searchHelp, topicForPath } from './helpContent';

describe('central de ajuda', () => {
  it('encontra tópico por rota, ignorando a barra final', () => {
    expect(topicForPath('/tarefas')?.id).toBe('tarefas');
    expect(topicForPath('/inexistente')).toBeNull();
  });

  it('busca por acento e por palavra-chave', () => {
    expect(searchHelp('orçamento').topics.map((t) => t.id)).toContain('financas');
    expect(searchHelp('backup').topics.map((t) => t.id)).toContain('dados');
  });

  it('busca também nas perguntas frequentes', () => {
    expect(searchHelp('dois aparelhos').faq.length).toBeGreaterThan(0);
  });

  it('frase sem resultado devolve listas vazias', () => {
    const result = searchHelp('xyzabc');
    expect(result.topics).toHaveLength(0);
    expect(result.faq).toHaveLength(0);
    expect(searchHelp('').topics).toHaveLength(0);
  });

  it('não promete integração não implementada', () => {
    const text = JSON.stringify(HELP_TOPICS) + JSON.stringify(HELP_FAQ);
    expect(text).toContain('backend');
    expect(text.toLowerCase()).not.toContain('sincronização automática está pronta');
  });
});
