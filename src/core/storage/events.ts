import type { DomainStoreName } from '@/core/types/entities';

export interface StorageChangeEvent {
  storeName: DomainStoreName;
  recordId?: string;
  source: 'local' | 'remote';
}

type StorageChangeListener = (event: StorageChangeEvent) => void;

const listeners = new Set<StorageChangeListener>();

export function subscribeStorageChanges(
  listener: StorageChangeListener,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitStorageChange(event: StorageChangeEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Isolate listener errors
    }
  }
}
