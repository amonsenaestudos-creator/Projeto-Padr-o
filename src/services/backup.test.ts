import { describe, expect, it } from 'vitest';
import { BACKUP_STALE_DAYS, BACKUP_TABLES, TABLE_LABEL, describeBackupAge } from './backup';

const now = new Date('2026-12-19T12:00:00.000Z');

describe('describeBackupAge', () => {
  it('avisa quando nunca houve backup', () => {
    const age = describeBackupAge(null, now);
    expect(age.stale).toBe(true);
    expect(age.days).toBeNull();
    expect(age.label).toContain('Nenhum backup');
  });

  it('conta dias e não marca como antigo antes do limite', () => {
    const age = describeBackupAge('2026-12-17T12:00:00.000Z', now);
    expect(age.days).toBe(2);
    expect(age.stale).toBe(false);
    expect(age.label).toContain('há 2 dias');
  });

  it('marca como antigo a partir do limite configurado', () => {
    const then = new Date(now.getTime() - BACKUP_STALE_DAYS * 86_400_000).toISOString();
    const age = describeBackupAge(then, now);
    expect(age.days).toBe(BACKUP_STALE_DAYS);
    expect(age.stale).toBe(true);
    expect(age.label).toContain('Exporte outro');
  });

  it('trata data inválida como ausência de backup', () => {
    expect(describeBackupAge('não é data', now).stale).toBe(true);
  });

  it('mostra "hoje" para backup do mesmo dia', () => {
    expect(describeBackupAge(now.toISOString(), now).label).toContain('hoje');
  });
});

describe('backup completo', () => {
  it('inclui flashcards e revisões com rótulo legível', () => {
    expect(BACKUP_TABLES).toContain('flashcards');
    expect(BACKUP_TABLES).toContain('flashcard_reviews');
    expect(TABLE_LABEL.flashcards).toBe('Flashcards');
    expect(TABLE_LABEL.flashcard_reviews).toBe('Revisões de flashcards');
  });

  it('não repete tabelas e mantém todas com rótulo', () => {
    expect(new Set(BACKUP_TABLES).size).toBe(BACKUP_TABLES.length);
    for (const table of BACKUP_TABLES) expect(TABLE_LABEL[table]?.length).toBeGreaterThan(0);
  });
});
