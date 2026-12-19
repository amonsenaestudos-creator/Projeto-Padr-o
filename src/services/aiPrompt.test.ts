import { describe, expect, it } from 'vitest';
import { BACKUP_TABLE_DOCS, buildFullBackupAIPrompt, buildFullGenerationAIPrompt } from './aiPrompt';
import type { BackupEnvelope } from './backup';

const backup: BackupEnvelope = {
  format: 'central-rotina', version: 1, type: 'full_backup', exportedAt: '2026-12-18T12:00:00.000Z', source: 'central-de-rotina',
  data: { tables: { settings: [], tasks: [], finance_transactions: [], learning_tracks: [], journal_entries: [] } },
};

describe('prompts de IA', () => {
  it('prompt completo cobre todas as tabelas documentadas e pede full_backup', () => {
    const prompt = buildFullBackupAIPrompt(backup, 'organize tudo');
    expect(prompt).toContain('"type": "full_backup"');
    for (const table of Object.keys(BACKUP_TABLE_DOCS)) expect(prompt).toContain(`- ${table}:`);
    expect(prompt).toContain('MEU PEDIDO: organize tudo');
  });

  it('prompt mestre "gerar tudo" inclui perfil, metas, backup e exigência de preencher todas as tabelas', () => {
    const prompt = buildFullGenerationAIPrompt(backup, '');
    expect(prompt).toContain('GERAR ABSOLUTAMENTE TODOS OS DADOS');
    expect(prompt).toContain('IFBA Campus Camaçari');
    expect(prompt).toContain('METAS MÍNIMAS DE DADOS');
    expect(prompt).toContain('Nenhuma tabela pode ficar vazia');
    expect(prompt).toContain('"finance_transactions"');
    expect(prompt).toContain('"type": "full_backup"');
    expect(prompt).toContain('MEU PEDIDO: Gere absolutamente todos os dados');
    for (const table of Object.keys(BACKUP_TABLE_DOCS)) expect(prompt).toContain(`- ${table}:`);
  });
});
