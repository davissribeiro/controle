import { afterEach, describe, expect, it } from 'vitest';
import { deleteControleDB } from '@/core/storage/db';
import { createRepository } from '@/core/storage/repository';
import { subscribeStorageChanges } from '@/core/storage/events';
import {
  buildCloudDocId,
  resolveSyncConflict,
  stripUndefinedDeep,
} from './conflict';
import { FirestoreSyncEngine } from './firestoreSync';

afterEach(async () => {
  await deleteControleDB();
});

describe('Sync conflict resolution and helpers', () => {
  it('resolves LWW conflicts using updatedAt timestamps and preserves unsynced ties', () => {
    expect(
      resolveSyncConflict(
        { updatedAt: '2026-12-28T10:00:00.000Z', syncStatus: 'synced' },
        { updatedAt: '2026-12-28T10:05:00.000Z' },
      ),
    ).toBe('remote');

    expect(
      resolveSyncConflict(
        { updatedAt: '2026-12-28T10:10:00.000Z', syncStatus: 'pending' },
        { updatedAt: '2026-12-28T10:05:00.000Z' },
      ),
    ).toBe('local');

    expect(
      resolveSyncConflict(
        { updatedAt: '2026-12-28T10:05:00.000Z', syncStatus: 'synced' },
        { updatedAt: '2026-12-28T10:05:00.000Z' },
      ),
    ).toBe('equal');

    expect(
      resolveSyncConflict(
        { updatedAt: '2026-12-28T10:05:00.000Z', syncStatus: 'local' },
        { updatedAt: '2026-12-28T10:05:00.000Z' },
      ),
    ).toBe('local');

    expect(resolveSyncConflict(null, { updatedAt: '2026-12-28T10:00:00.000Z' })).toBe(
      'remote',
    );
    expect(
      resolveSyncConflict(
        { updatedAt: '2026-12-28T10:00:00.000Z', syncStatus: 'local' },
        null,
      ),
    ).toBe('local');
  });

  it('builds collision-free owner-scoped Firestore doc IDs', () => {
    expect(buildCloudDocId('uid123', 'billcheck:abc:2026-12')).toBe(
      'uid123_billcheck:abc:2026-12',
    );
    expect(buildCloudDocId('uid123', 'a/b')).toBe('uid123_a_b');
  });

  it('strips undefined values deeply without dropping null or false', () => {
    const cleaned = stripUndefinedDeep({
      id: '1',
      note: undefined,
      deletedAt: null,
      active: false,
      nested: { a: 1, b: undefined, list: [1, undefined, { x: undefined, y: 'ok' }] },
    });

    expect(cleaned).toEqual({
      id: '1',
      deletedAt: null,
      active: false,
      nested: { a: 1, list: [1, { y: 'ok' }] },
    });
    expect('note' in cleaned).toBe(false);
  });

  it('emits local storage events on repository mutations and keeps engine in local_only mode when signed out', async () => {
    const events: Array<{ storeName: string; source: string }> = [];
    const unsub = subscribeStorageChanges((ev) => {
      events.push({ storeName: ev.storeName, source: ev.source });
    });

    const repo = createRepository('finance_bills');
    const created = await repo.create({ name: 'Energia', active: true });
    await repo.update(created.id, { dueDay: 12 });
    await repo.softDelete(created.id);
    unsub();

    expect(events).toHaveLength(3);
    expect(events.every((e) => e.storeName === 'finance_bills' && e.source === 'local')).toBe(
      true,
    );

    const engine = new FirestoreSyncEngine();
    expect(engine.getSnapshot()).toMatchObject({
      mode: 'local_only',
      state: 'idle',
      pendingCount: 0,
    });
    const afterSync = await engine.syncNow();
    expect(afterSync.mode).toBe('local_only');
  });

  it('resolves same-origin authDomain on HTTPS hosted origins and parses native auth deep links', async () => {
    const { resolveAuthDomain } = await import('./firebase');
    const { parseNativeAuthCallbackUrl } = await import('./SyncContext');
    const { buildAppAuthCallbackUrl } = await import('@/pages/MobileAuthPage');

    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('https://controle-pessoal.cloud.run/configuracoes'),
    });
    expect(resolveAuthDomain()).toBe('controle-pessoal.cloud.run');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('http://localhost:8080/configuracoes'),
    });
    expect(resolveAuthDomain()).toBe('acoustic-palace-93zd3.firebaseapp.com');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });

    const callbackUrl = buildAppAuthCallbackUrl('id-tok-123', 'acc-tok-456');
    expect(parseNativeAuthCallbackUrl(callbackUrl)).toEqual({
      idToken: 'id-tok-123',
      accessToken: 'acc-tok-456',
      error: null,
    });
    expect(parseNativeAuthCallbackUrl('https://example.com/other')).toBeNull();
  });
});
