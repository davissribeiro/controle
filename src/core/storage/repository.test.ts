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
  it('initializes all version 2 object stores cleanly', async () => {
    const db = await openControleDB();
    const storeNames = [...db.objectStoreNames].sort();

    expect(db.version).toBe(2);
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
      'notes',
    ]);
  });

  it('migrates an existing v1 database to v2 without losing records or app_meta', async () => {
    const { openDB } = await import('idb');
    const { DB_NAME, closeControleDB } = await import('./db');

    // Simulate a legacy v1 database already populated on a user's device
    const v1Db = await openDB(DB_NAME, 1, {
      upgrade(db) {
        const health = db.createObjectStore('health_entries', { keyPath: 'id' });
        health.createIndex('by_date', 'date', { unique: true });
        health.createIndex('by_updatedAt', 'updatedAt');
        db.createObjectStore('app_meta', { keyPath: 'key' });
      },
    });
    await v1Db.put('health_entries', {
      id: 'h-legacy-1',
      date: '2026-12-30',
      weightKg: 70.2,
      meals: {
        morning: { text: 'Café', skipped: false },
        lunch: { text: 'Almoço', skipped: false },
        afternoon: { text: '', skipped: true },
        night: { text: 'Jantar', skipped: false },
      },
      exercise: { isRest: true, activities: [] },
      createdAt: '2026-12-30T10:00:00.000Z',
      updatedAt: '2026-12-30T10:00:00.000Z',
      deletedAt: null,
      syncStatus: 'local',
      schemaVersion: 1,
    });
    await v1Db.put('app_meta', {
      key: 'investments_lock',
      value: { type: 'pin', hash: 'legacy-hash', salt: 'legacy-salt', updatedAt: '2026-12-30T10:00:00.000Z' },
      updatedAt: '2026-12-30T10:00:00.000Z',
    });
    v1Db.close();
    await closeControleDB();

    // Opening with v2 must preserve legacy data and create the new notes store
    const upgraded = await openControleDB();
    expect(upgraded.version).toBe(2);
    expect(upgraded.objectStoreNames.contains('notes')).toBe(true);
    const preservedHealth = await upgraded.get('health_entries', 'h-legacy-1');
    expect(preservedHealth?.weightKg).toBe(70.2);
    const preservedLock = await getMeta<{ type: string; hash: string }>('investments_lock');
    expect(preservedLock?.hash).toBe('legacy-hash');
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
