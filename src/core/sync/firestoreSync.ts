import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { openControleDB } from '@/core/storage/db';
import {
  emitStorageChange,
  subscribeStorageChanges,
} from '@/core/storage/events';
import type {
  DomainEntityMap,
  DomainStoreName,
  SyncableRecord,
} from '@/core/types/entities';
import { BACKUP_DOMAIN_STORES } from '@/core/import/backup';
import {
  buildCloudDocId,
  resolveSyncConflict,
  stripUndefinedDeep,
} from './conflict';
import {
  getFirebaseServices,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type { SyncAdapter, SyncListener, SyncSnapshot } from './types';

/**
 * Bidirectional offline-first Firestore sync engine.
 * - Keeps IndexedDB as the immediate source of truth (works offline & without login).
 * - When a user signs in, pushes all local/pending records to Firestore (scoped by ownerId)
 *   and attaches real-time onSnapshot listeners filtered by where('ownerId', '==', uid).
 * - Automatically retries pending pushes when network comes back online.
 */
export class FirestoreSyncEngine implements SyncAdapter {
  private snapshot: SyncSnapshot = {
    mode: 'local_only',
    state: 'idle',
    lastSyncedAt: null,
    pendingCount: 0,
    errorMessage: null,
  };

  private readonly listeners = new Set<SyncListener>();
  private firestoreUnsubs: Unsubscribe[] = [];
  private storageUnsub: (() => void) | null = null;
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;
  private activeUid: string | null = null;
  private pushing = false;

  getSnapshot(): SyncSnapshot {
    return this.snapshot;
  }

  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<SyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      try {
        listener(this.snapshot);
      } catch {
        // Isolate listener errors
      }
    }
  }

  async attachUser(uid: string): Promise<void> {
    if (this.activeUid === uid) return;
    this.detachUser();
    this.activeUid = uid;

    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;

    this.emit({
      mode: 'cloud_connected',
      state: isOffline ? 'offline' : 'syncing',
      errorMessage: null,
    });

    // Listen for local IndexedDB writes to push continuously
    this.storageUnsub = subscribeStorageChanges((event) => {
      if (event.source === 'local' && this.activeUid) {
        void this.pushStorePending(event.storeName, this.activeUid);
      }
    });

    if (typeof window !== 'undefined') {
      this.onlineHandler = () => {
        if (this.activeUid) void this.syncNow();
      };
      this.offlineHandler = () => {
        this.emit({ state: 'offline' });
      };
      window.addEventListener('online', this.onlineHandler);
      window.addEventListener('offline', this.offlineHandler);
    }

    // Attach real-time Firestore listeners scoped strictly to ownerId == uid
    const { db } = getFirebaseServices();
    for (const storeName of BACKUP_DOMAIN_STORES) {
      const q = query(
        collection(db, storeName),
        where('ownerId', '==', uid),
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          void this.applyRemoteChanges(
            storeName,
            snap.docs.map((d) => d.data() as DomainEntityMap[typeof storeName]),
          );
        },
        (err) => {
          const msg = err instanceof Error ? err.message : String(err);
          this.emit({
            state: 'error',
            errorMessage: msg,
          });
          if (msg.toLowerCase().includes('permission')) {
            try {
              handleFirestoreError(err, OperationType.LIST, storeName);
            } catch {
              // Already logged structured FirestoreErrorInfo
            }
          }
        },
      );
      this.firestoreUnsubs.push(unsub);
    }

    await this.syncNow();
  }

  detachUser(): void {
    this.activeUid = null;
    for (const unsub of this.firestoreUnsubs) {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.firestoreUnsubs = [];
    this.storageUnsub?.();
    this.storageUnsub = null;

    if (typeof window !== 'undefined') {
      if (this.onlineHandler) {
        window.removeEventListener('online', this.onlineHandler);
        this.onlineHandler = null;
      }
      if (this.offlineHandler) {
        window.removeEventListener('offline', this.offlineHandler);
        this.offlineHandler = null;
      }
    }

    this.emit({
      mode: 'local_only',
      state: 'idle',
      pendingCount: 0,
      errorMessage: null,
    });
  }

  async syncNow(): Promise<SyncSnapshot> {
    if (!this.activeUid) return this.snapshot;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const pending = await this.countPendingRecords();
      this.emit({ state: 'offline', pendingCount: pending });
      return this.snapshot;
    }
    if (this.pushing) return this.snapshot;

    this.pushing = true;
    this.emit({ state: 'syncing', errorMessage: null });

    try {
      for (const storeName of BACKUP_DOMAIN_STORES) {
        if (!this.activeUid) break;
        await this.pushStorePending(storeName, this.activeUid);
      }
      const pending = await this.countPendingRecords();
      this.emit({
        state: pending > 0 ? 'offline' : 'synced',
        pendingCount: pending,
        lastSyncedAt: new Date().toISOString(),
        errorMessage: null,
      });
    } catch (err) {
      const pending = await this.countPendingRecords();
      this.emit({
        state: 'error',
        pendingCount: pending,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.pushing = false;
    }

    return this.snapshot;
  }

  private async countPendingRecords(): Promise<number> {
    const db = await openControleDB();
    let count = 0;
    for (const storeName of BACKUP_DOMAIN_STORES) {
      const all = await db.getAll(storeName);
      for (const rec of all) {
        if (rec.syncStatus !== 'synced') count += 1;
      }
    }
    return count;
  }

  private async pushStorePending(
    storeName: DomainStoreName,
    uid: string,
  ): Promise<void> {
    const idb = await openControleDB();
    const all = (await idb.getAll(storeName)) as SyncableRecord[];
    const dirty = all.filter(
      (rec) => rec.syncStatus !== 'synced' || rec.ownerId !== uid,
    );
    if (dirty.length === 0) return;

    const { db } = getFirebaseServices();
    for (const rec of dirty) {
      const cloudId = buildCloudDocId(uid, rec.id);
      const docPath = `${storeName}/${cloudId}`;
      const recordForCloud = stripUndefinedDeep({
        ...rec,
        ownerId: uid,
        syncStatus: 'synced' as const,
      });

      try {
        await setDoc(doc(db, storeName, cloudId), recordForCloud, {
          merge: false,
        });
        await idb.put(
          storeName,
          recordForCloud as DomainEntityMap[typeof storeName],
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        }
        throw err;
      }
    }

    const pending = await this.countPendingRecords();
    this.emit({
      pendingCount: pending,
      lastSyncedAt: new Date().toISOString(),
      state: pending === 0 ? 'synced' : this.snapshot.state,
    });
  }

  private async applyRemoteChanges<S extends DomainStoreName>(
    storeName: S,
    remoteDocs: Array<DomainEntityMap[S]>,
  ): Promise<void> {
    if (!this.activeUid) return;
    const idb = await openControleDB();
    let changed = false;

    for (const remote of remoteDocs) {
      if (!remote || !remote.id) continue;
      const local = (await idb.get(storeName, remote.id)) as
        | DomainEntityMap[S]
        | undefined;

      const winner = resolveSyncConflict(local, remote);
      if (winner === 'remote') {
        // Respect unique indexes (e.g. health_entries by_date, finance_categories by_name)
        if (storeName === 'health_entries') {
          const remoteDate = (remote as DomainEntityMap['health_entries']).date;
          const byDate = await idb.getFromIndex(
            'health_entries',
            'by_date',
            remoteDate,
          );
          if (byDate && byDate.id !== remote.id) {
            if (resolveSyncConflict(byDate, remote) !== 'remote') continue;
            await idb.delete('health_entries', byDate.id);
          }
        }
        if (storeName === 'finance_categories') {
          const remoteName = (remote as DomainEntityMap['finance_categories'])
            .name;
          const byName = await idb.getFromIndex(
            'finance_categories',
            'by_name',
            remoteName,
          );
          if (byName && byName.id !== remote.id) {
            if (resolveSyncConflict(byName, remote) !== 'remote') continue;
            await idb.delete('finance_categories', byName.id);
          }
        }

        await idb.put(storeName, {
          ...remote,
          syncStatus: 'synced',
        });
        changed = true;
      }
    }

    if (changed) {
      emitStorageChange({ storeName, source: 'remote' });
    }

    const pending = await this.countPendingRecords();
    this.emit({
      pendingCount: pending,
      lastSyncedAt: new Date().toISOString(),
      state: pending === 0 ? 'synced' : this.snapshot.state,
    });
  }
}

export const firestoreSyncEngine = new FirestoreSyncEngine();
