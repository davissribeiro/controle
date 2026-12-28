import type { SyncableRecord } from '@/core/types/entities';

export type ConflictResolution = 'local' | 'remote' | 'equal';

/**
 * Deterministic Last-Write-Wins (LWW) conflict resolver comparing ISO-8601 updatedAt timestamps.
 * Ties favor remote if local is already synced, otherwise local so unsaved offline edits are never silently lost.
 */
export function resolveSyncConflict(
  local: Pick<SyncableRecord, 'updatedAt' | 'syncStatus'> | null | undefined,
  remote: Pick<SyncableRecord, 'updatedAt'> | null | undefined,
): ConflictResolution {
  if (!local && !remote) return 'equal';
  if (!local) return 'remote';
  if (!remote) return 'local';

  const localMs = Date.parse(local.updatedAt);
  const remoteMs = Date.parse(remote.updatedAt);

  if (Number.isFinite(localMs) && Number.isFinite(remoteMs)) {
    if (remoteMs > localMs) return 'remote';
    if (localMs > remoteMs) return 'local';
  } else {
    if (remote.updatedAt > local.updatedAt) return 'remote';
    if (local.updatedAt > remote.updatedAt) return 'local';
  }

  return local.syncStatus === 'synced' ? 'equal' : 'local';
}

/**
 * Builds a deterministic, collision-free Firestore document ID scoped to the owner UID.
 */
export function buildCloudDocId(uid: string, localId: string): string {
  const safeLocal = localId.replace(/\//g, '_');
  return `${uid}_${safeLocal}`;
}

/**
 * Recursively removes `undefined` values because Cloud Firestore rejects undefined fields.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}
