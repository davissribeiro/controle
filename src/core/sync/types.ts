export type SyncMode = 'local_only' | 'cloud_connected';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncSnapshot {
  mode: SyncMode;
  state: SyncState;
  lastSyncedAt: string | null;
  pendingCount: number;
  errorMessage?: string | null;
}

export type SyncListener = (snapshot: SyncSnapshot) => void;

export interface SyncAdapter {
  getSnapshot(): SyncSnapshot;
  subscribe(listener: SyncListener): () => void;
  syncNow(): Promise<SyncSnapshot>;
}

/**
 * Default adapter used while the app operates 100% locally (IndexedDB).
 * Replaced/extended in Etapa 8 with bidirectional cloud sync.
 */
export class LocalOnlySyncAdapter implements SyncAdapter {
  private snapshot: SyncSnapshot = {
    mode: 'local_only',
    state: 'idle',
    lastSyncedAt: null,
    pendingCount: 0,
    errorMessage: null,
  };

  getSnapshot(): SyncSnapshot {
    return this.snapshot;
  }

  subscribe(listener: SyncListener): () => void {
    listener(this.snapshot);
    return () => {
      // No background channel in local-only mode.
    };
  }

  async syncNow(): Promise<SyncSnapshot> {
    return this.snapshot;
  }
}

export const defaultSyncAdapter: SyncAdapter = new LocalOnlySyncAdapter();
