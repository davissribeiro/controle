import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteControleDB,
  getMeta,
  openControleDB,
  setMeta,
} from './db';
import { createRepository } from './repository';

afterEach(async () => {
  await deleteControleDB();
});

describe('IndexedDB schema and Repository', () => {
  it('initializes all version 1 object stores cleanly', async () => {
    const db = await openControleDB();
    const storeNames = [...db.objectStoreNames].sort();

    expect(storeNames).toEqual([
      'app_meta',
      'appointments',
      'finance_bill_checks',
      'finance_bills',
      'finance_categories',
      'finance_expenses',
      'finance_investments',
      'finance_recurring',
      'finance_settlement_items',
      'finance_settlement_people',
      'health_entries',
    ]);
  });

  it('persists and retrieves app_meta preferences', async () => {
    expect(await getMeta('preferences')).toBeNull();

    await setMeta('preferences', { theme: 'dark', disabledModules: ['finance'] });
    const saved = await getMeta<{ theme: string; disabledModules: string[] }>(
      'preferences',
    );

    expect(saved).toEqual({ theme: 'dark', disabledModules: ['finance'] });
  });

  it('performs CRUD and soft-delete with sync metadata on domain stores', async () => {
    const repo = createRepository('appointments');

    const created = await repo.create({
      title: 'Retorno na nutricionista',
      date: '2027-01-05',
      time: '08:00',
      startAt: '2027-01-05T08:00:00',
      notes: 'Levar resultado dos exames',
      reminders: [
        { id: 'r1', type: 'day_before_at', atTime: '20:00', enabled: true },
        { id: 'r2', type: 'hours_before', offsetValue: 2, enabled: true },
      ],
    });

    expect(created.id).toBeTruthy();
    expect(created.syncStatus).toBe('local');
    expect(created.deletedAt).toBeNull();
    expect(await repo.count()).toBe(1);

    const updated = await repo.update(created.id, {
      notes: 'Levar exames de sangue',
    });
    expect(updated?.notes).toBe('Levar exames de sangue');

    const didDelete = await repo.softDelete(created.id);
    expect(didDelete).toBe(true);
    expect(await repo.getById(created.id)).toBeNull();
    expect(await repo.count()).toBe(0);

    const allWithDeleted = await repo.listAllIncludingDeleted();
    expect(allWithDeleted).toHaveLength(1);
    expect(allWithDeleted[0].deletedAt).toBeTruthy();
  });
});
