import { openControleDB } from './db';
import { emitStorageChange } from './events';
import type {
  DomainEntityMap,
  DomainStoreName,
  SyncableRecord,
} from '@/core/types/entities';

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${random}`;
}

export type NewEntityInput<T extends SyncableRecord> = Omit<
  T,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'syncStatus' | 'schemaVersion'
> & {
  id?: string;
  schemaVersion?: number;
};

export interface Repository<T extends SyncableRecord> {
  storeName: DomainStoreName;
  create(input: NewEntityInput<T>): Promise<T>;
  upsert(record: T): Promise<T>;
  update(id: string, patch: Partial<Omit<T, 'id' | 'createdAt'>>): Promise<T | null>;
  getById(id: string): Promise<T | null>;
  list(): Promise<T[]>;
  listAllIncludingDeleted(): Promise<T[]>;
  softDelete(id: string): Promise<boolean>;
  hardDelete(id: string): Promise<void>;
  count(): Promise<number>;
}

export function createRepository<S extends DomainStoreName>(
  storeName: S,
  defaultSchemaVersion = 1,
): Repository<DomainEntityMap[S]> {
  type Entity = DomainEntityMap[S];

  return {
    storeName,

    async create(input: NewEntityInput<Entity>): Promise<Entity> {
      const db = await openControleDB();
      const now = new Date().toISOString();
      const record = {
        ...input,
        id: input.id ?? createId(),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'local',
        ownerId: input.ownerId ?? null,
        schemaVersion: input.schemaVersion ?? defaultSchemaVersion,
      } as Entity;

      await db.put(storeName, record);
      emitStorageChange({ storeName, recordId: record.id, source: 'local' });
      return record;
    },

    async upsert(record: Entity): Promise<Entity> {
      const db = await openControleDB();
      const updated = {
        ...record,
        updatedAt: new Date().toISOString(),
        syncStatus: record.ownerId ? 'pending' : 'local',
      } as Entity;
      await db.put(storeName, updated);
      emitStorageChange({ storeName, recordId: updated.id, source: 'local' });
      return updated;
    },

    async update(
      id: string,
      patch: Partial<Omit<Entity, 'id' | 'createdAt'>>,
    ): Promise<Entity | null> {
      const db = await openControleDB();
      const existing = await db.get(storeName, id);
      if (!existing || existing.deletedAt) return null;

      const updated = {
        ...existing,
        ...patch,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
        syncStatus: existing.ownerId ? 'pending' : 'local',
      } as Entity;

      await db.put(storeName, updated);
      emitStorageChange({ storeName, recordId: updated.id, source: 'local' });
      return updated;
    },

    async getById(id: string): Promise<Entity | null> {
      const db = await openControleDB();
      const record = await db.get(storeName, id);
      if (!record || record.deletedAt) return null;
      return record as Entity;
    },

    async list(): Promise<Entity[]> {
      const db = await openControleDB();
      const all = await db.getAll(storeName);
      return all.filter((item) => !item.deletedAt) as Entity[];
    },

    async listAllIncludingDeleted(): Promise<Entity[]> {
      const db = await openControleDB();
      return (await db.getAll(storeName)) as Entity[];
    },

    async softDelete(id: string): Promise<boolean> {
      const db = await openControleDB();
      const existing = await db.get(storeName, id);
      if (!existing || existing.deletedAt) return false;

      const now = new Date().toISOString();
      const deleted = {
        ...existing,
        deletedAt: now,
        updatedAt: now,
        syncStatus: existing.ownerId ? 'pending' : 'local',
      } as Entity;

      await db.put(storeName, deleted);
      emitStorageChange({ storeName, recordId: id, source: 'local' });
      return true;
    },

    async hardDelete(id: string): Promise<void> {
      const db = await openControleDB();
      await db.delete(storeName, id);
    },

    async count(): Promise<number> {
      const active = await this.list();
      return active.length;
    },
  };
}
