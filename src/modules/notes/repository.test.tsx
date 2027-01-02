import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import {
  exportFullBackupJson,
  restoreFullBackupJson,
  validateBackupJson,
} from '@/core/import/backup';
import {
  getPrivateLockConfig,
  savePrivateLock,
  verifyPrivateLock,
} from '@/core/security/privateLock';
import {
  getInvestmentsLockConfig,
  saveInvestmentsLock,
  verifyInvestmentsLock,
} from '@/modules/finance/lock';
import { PrivateLockGate } from '@/components/security/PrivateLockGate';
import {
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_MAX_TOPICS,
  NOTE_TITLE_MAX_LENGTH,
  notesRepository,
} from './repository';

afterEach(async () => {
  await deleteControleDB();
});

describe('notesRepository (CRUD, pinning, privacy isolation, bounds)', () => {
  it('creates, updates, pins, moves privacy, and soft-deletes freeform and topics notes', async () => {
    const textNote = await notesRepository.save({
      title: 'Ideias da semana',
      format: 'text',
      content: 'Rever planejamento\n- Ler capítulo 2\n. Pesquisar voos',
      isPrivate: false,
      pinned: false,
    });

    const topicsNote = await notesRepository.save({
      title: 'Mercado',
      format: 'topics',
      topics: [
        { text: 'Café', checked: false },
        { text: 'Aveia', checked: true },
        { text: '   ', checked: false }, // blank topic ignored
      ],
      isPrivate: false,
      pinned: true,
    });

    expect(textNote.format).toBe('text');
    expect(textNote.topics).toEqual([]);
    expect(topicsNote.format).toBe('topics');
    expect(topicsNote.topics).toHaveLength(2);
    expect(topicsNote.topics[0].id).toBeTruthy();

    // Pinned note sorts first
    const publicNotes = await notesRepository.listByPrivacy(false);
    expect(publicNotes.map((n) => n.id)).toEqual([topicsNote.id, textNote.id]);

    // Toggle pin on textNote and move topicsNote to Privadas
    const pinnedText = await notesRepository.togglePinned(textNote.id);
    expect(pinnedText?.pinned).toBe(true);

    const movedPrivate = await notesRepository.setPrivacy(topicsNote.id, true);
    expect(movedPrivate?.isPrivate).toBe(true);

    expect((await notesRepository.listByPrivacy(false)).map((n) => n.id)).toEqual([
      textNote.id,
    ]);
    expect((await notesRepository.listByPrivacy(true)).map((n) => n.id)).toEqual([
      topicsNote.id,
    ]);

    // Soft-delete removes from active queries
    expect(await notesRepository.remove(textNote.id)).toBe(true);
    expect(await notesRepository.getById(textNote.id)).toBeNull();
    expect(await notesRepository.countByPrivacy(false)).toBe(0);
    expect(await notesRepository.countByPrivacy(true)).toBe(1);
  });

  it('strictly isolates private notes from public search', async () => {
    await notesRepository.save({
      title: 'Lista aberta',
      format: 'text',
      content: 'Comprar caderno',
      isPrivate: false,
    });
    await notesRepository.save({
      title: 'Senha secreta',
      format: 'text',
      content: 'Segredo confidencial do cofre',
      isPrivate: true,
    });

    const publicSearch = await notesRepository.search('segredo', false);
    expect(publicSearch).toHaveLength(0);

    const privateSearch = await notesRepository.search('segredo', true);
    expect(privateSearch).toHaveLength(1);
    expect(privateSearch[0].title).toBe('Senha secreta');
  });

  it('clamps field sizes to match Firestore security rule limits', async () => {
    const oversizedTopics = Array.from({ length: NOTE_MAX_TOPICS + 25 }, (_, i) => ({
      text: `Item ${i + 1}`,
      checked: false,
    }));

    const note = await notesRepository.save({
      title: 'A'.repeat(NOTE_TITLE_MAX_LENGTH + 50),
      format: 'topics',
      content: 'B'.repeat(NOTE_CONTENT_MAX_LENGTH + 200),
      topics: oversizedTopics,
    });

    expect(note.title.length).toBe(NOTE_TITLE_MAX_LENGTH);
    expect(note.content.length).toBe(NOTE_CONTENT_MAX_LENGTH);
    expect(note.topics.length).toBe(NOTE_MAX_TOPICS);
  });
});

describe('Notes backup & backwards-compatible JSON restore', () => {
  it('exports and restores notes while staying compatible with legacy v1 backups without notes', async () => {
    await notesRepository.save({
      title: 'Nota pública',
      format: 'text',
      content: 'Conteúdo https://example.com',
      isPrivate: false,
      pinned: true,
    });
    await notesRepository.save({
      title: 'Nota privada',
      format: 'topics',
      topics: [{ text: 'Tópico privado', checked: false }],
      isPrivate: true,
    });

    const exported = await exportFullBackupJson();
    expect(exported.dbVersion).toBe(2);
    expect(exported.stores.notes).toHaveLength(2);

    const validated = validateBackupJson(JSON.stringify(exported));
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    expect(validated.counts.notes).toBe(2);

    await deleteControleDB();
    const restored = await restoreFullBackupJson(validated.payload, 'replace');
    expect(restored.importedCount).toBe(2);
    expect(await notesRepository.countByPrivacy(false)).toBe(1);
    expect(await notesRepository.countByPrivacy(true)).toBe(1);

    // Legacy v1 backup JSON missing the `notes` store key must validate and restore cleanly
    const legacyBackup = {
      format: 'controle-backup',
      version: 1,
      dbVersion: 1,
      exportedAt: '2026-12-20T00:00:00.000Z',
      stores: {
        health_entries: [],
        appointments: [],
        finance_expenses: [],
        finance_categories: [],
        finance_bills: [],
        finance_bill_checks: [],
        finance_recurring: [],
        finance_settlement_people: [],
        finance_settlement_items: [],
        finance_investments: [],
      },
    };
    const legacyValidated = validateBackupJson(JSON.stringify(legacyBackup));
    expect(legacyValidated.ok).toBe(true);
    if (!legacyValidated.ok) return;
    expect(legacyValidated.counts.notes).toBe(0);
  });
});

describe('Shared private PIN/pattern lock between Financeiro and Notas', () => {
  it('reuses the exact same lock config across Financeiro and Notas Privadas', async () => {
    await saveInvestmentsLock('pin', '4826');

    const coreConfig = await getPrivateLockConfig();
    expect(coreConfig).not.toBeNull();
    expect(await verifyPrivateLock(coreConfig!, '4826')).toBe(true);
    expect(await verifyPrivateLock(coreConfig!, '0000')).toBe(false);

    // Updating from core/Notas updates Financeiro immediately
    await savePrivateLock('pattern', '1-2-3-6');
    const financeConfig = await getInvestmentsLockConfig();
    expect(financeConfig?.type).toBe('pattern');
    expect(await verifyInvestmentsLock(financeConfig!, '1-2-3-6')).toBe(true);
  });

  it('unlocks PrivateLockGate with a PIN already configured in Financeiro', async () => {
    await saveInvestmentsLock('pin', '1357');
    const user = userEvent.setup();

    render(
      <PrivateLockGate
        lockedTitle="Notas privadas bloqueadas"
        pinUnlockDescription="Digite seu PIN para abrir notas privadas."
      >
        {() => <div>Segredo desbloqueado</div>}
      </PrivateLockGate>,
    );

    expect(await screen.findByText('Notas privadas bloqueadas')).toBeInTheDocument();
    expect(screen.queryByText('Segredo desbloqueado')).not.toBeInTheDocument();

    await user.type(document.getElementById('lock-unlock-pin')!, '1357');
    await user.click(document.getElementById('lock-unlock-submit')!);

    expect(await screen.findByText('Segredo desbloqueado')).toBeInTheDocument();
  });
});
