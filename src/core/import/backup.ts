import { PREFERENCES_UPDATED_EVENT } from '@/core/preferences/PreferencesContext';
import { DB_VERSION, openControleDB } from '@/core/storage/db';
import { emitStorageChange } from '@/core/storage/events';
import type {
  AppPreferences,
  DomainEntityMap,
  DomainStoreName,
  SyncableRecord,
} from '@/core/types/entities';
import { sanitizeCycleStartDay } from '@/modules/finance/utils';

export const BACKUP_FORMAT = 'controle-backup';
export const BACKUP_VERSION = 1;

export const BACKUP_DOMAIN_STORES: readonly DomainStoreName[] = [
  'notes',
  'health_entries',
  'appointments',
  'finance_expenses',
  'finance_categories',
  'finance_bills',
  'finance_bill_checks',
  'finance_recurring',
  'finance_settlement_people',
  'finance_settlement_items',
  'finance_investments',
] as const;

export const STORE_LABELS_PT: Record<DomainStoreName, string> = {
  notes: 'Notas',
  health_entries: 'Saúde (registros diários)',
  appointments: 'Compromissos',
  finance_expenses: 'Financeiro — Gastos',
  finance_categories: 'Financeiro — Categorias',
  finance_bills: 'Financeiro — Contas fixas',
  finance_bill_checks: 'Financeiro — Marcações mensais',
  finance_recurring: 'Financeiro — Recorrentes',
  finance_settlement_people: 'Financeiro — Pessoas de acerto',
  finance_settlement_items: 'Financeiro — Lançamentos de acerto',
  finance_investments: 'Financeiro — Investimentos',
};

export interface ControleBackupPayload {
  format: typeof BACKUP_FORMAT;
  version: number;
  dbVersion: number;
  exportedAt: string;
  preferences?: AppPreferences | null;
  stores: {
    [K in DomainStoreName]: Array<DomainEntityMap[K]>;
  };
}

export async function exportFullBackupJson(): Promise<ControleBackupPayload> {
  const db = await openControleDB();
  const stores = {} as ControleBackupPayload['stores'];

  for (const storeName of BACKUP_DOMAIN_STORES) {
    const all = await db.getAll(storeName);
    (stores as Record<string, unknown[]>)[storeName] = all.filter(
      (item) => !item.deletedAt,
    );
  }

  const prefEntry = await db.get('app_meta', 'preferences');

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    dbVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    preferences: prefEntry ? (prefEntry.value as AppPreferences) : null,
    stores,
  };
}

export function validateBackupJson(
  rawText: string,
): { ok: true; payload: ControleBackupPayload; counts: Record<DomainStoreName, number>; totalRecords: number } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  const obj = parsed as Partial<ControleBackupPayload>;
  if (obj.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'Este arquivo não é um backup exportado pelo Controle.',
    };
  }
  if (!obj.stores || typeof obj.stores !== 'object') {
    return { ok: false, error: 'Backup sem seção de dados (stores).' };
  }

  const normalizedStores = {} as ControleBackupPayload['stores'];
  const counts = {} as Record<DomainStoreName, number>;
  let totalRecords = 0;

  for (const storeName of BACKUP_DOMAIN_STORES) {
    const list = (obj.stores as Record<string, unknown>)[storeName];
    if (list !== undefined && !Array.isArray(list)) {
      return {
        ok: false,
        error: `Coleção "${storeName}" em formato inválido.`,
      };
    }
    const items = Array.isArray(list) ? list : [];
    (normalizedStores as Record<string, unknown[]>)[storeName] = items;
    counts[storeName] = items.length;
    totalRecords += items.length;
  }

  return {
    ok: true,
    payload: {
      format: BACKUP_FORMAT,
      version: Number(obj.version ?? 1),
      dbVersion: Number(obj.dbVersion ?? DB_VERSION),
      exportedAt: String(obj.exportedAt ?? new Date().toISOString()),
      preferences: obj.preferences ?? null,
      stores: normalizedStores,
    },
    counts,
    totalRecords,
  };
}

export type BackupRestoreMode = 'merge' | 'merge_update' | 'replace';

export interface RestoreResult {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
}

function nextUpdatedTimestamp(existingIso?: string, incomingIso?: string): string {
  const nowMs = Date.now();
  const existingMs = existingIso ? Date.parse(existingIso) : 0;
  const incomingMs = incomingIso ? Date.parse(incomingIso) : 0;
  const bestMs = Math.max(
    nowMs,
    Number.isFinite(incomingMs) ? incomingMs : 0,
    Number.isFinite(existingMs) ? existingMs + 1000 : 0,
  );
  return new Date(bestMs).toISOString();
}

/**
 * Restores a validated backup into IndexedDB.
 * - 'merge': adds missing records without overwriting existing IDs (also checks unique indexes like health date and category name).
 * - 'merge_update': adds missing records AND updates records whose ID already exists (preserving immutable createdAt/ownerId for Firestore sync), leaving all other local records untouched.
 * - 'replace': clears domain stores first and writes the backup cleanly.
 * Note: Investments PIN/pattern lock in app_meta is never overwritten by backup restore.
 */
export async function restoreFullBackupJson(
  payload: ControleBackupPayload,
  mode: BackupRestoreMode,
): Promise<RestoreResult> {
  const db = await openControleDB();
  let importedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const touchedStores = new Set<DomainStoreName>();

  if (mode === 'replace') {
    for (const storeName of BACKUP_DOMAIN_STORES) {
      await db.clear(storeName);
      touchedStores.add(storeName);
    }
  }

  for (const storeName of BACKUP_DOMAIN_STORES) {
    const items = payload.stores[storeName] ?? [];
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object' || !('id' in rawItem)) {
        skippedCount += 1;
        continue;
      }

      const incoming = rawItem as SyncableRecord;

      if (mode === 'merge' || mode === 'merge_update') {
        const existingById = (await db.get(storeName, incoming.id)) as
          | SyncableRecord
          | undefined;
        if (existingById && !existingById.deletedAt) {
          if (mode === 'merge') {
            skippedCount += 1;
            continue;
          }
          // merge_update: overwrite payload fields while preserving immutable Firestore fields
          const mergedRecord = {
            ...incoming,
            id: existingById.id,
            createdAt: existingById.createdAt || incoming.createdAt,
            ownerId: existingById.ownerId ?? incoming.ownerId ?? null,
            updatedAt: nextUpdatedTimestamp(
              existingById.updatedAt,
              incoming.updatedAt,
            ),
            syncStatus: 'pending' as const,
          };
          await db.put(
            storeName,
            mergedRecord as DomainEntityMap[typeof storeName],
          );
          updatedCount += 1;
          touchedStores.add(storeName);
          continue;
        }

        // Respect unique indexes when inserting new records
        if (storeName === 'health_entries' && 'date' in rawItem) {
          const existingByDate = await db.getFromIndex(
            'health_entries',
            'by_date',
            (rawItem as DomainEntityMap['health_entries']).date,
          );
          if (existingByDate) {
            skippedCount += 1;
            continue;
          }
        }
        if (storeName === 'finance_categories' && 'name' in rawItem) {
          const existingByName = await db.getFromIndex(
            'finance_categories',
            'by_name',
            (rawItem as DomainEntityMap['finance_categories']).name,
          );
          if (existingByName) {
            skippedCount += 1;
            continue;
          }
        }
      }

      const recordToWrite = {
        ...incoming,
        syncStatus: 'pending' as const,
      };
      await db.put(
        storeName,
        recordToWrite as DomainEntityMap[typeof storeName],
      );
      importedCount += 1;
      touchedStores.add(storeName);
    }
  }

  if (payload.preferences) {
    if (mode === 'replace') {
      await db.put('app_meta', {
        key: 'preferences',
        value: payload.preferences,
        updatedAt: new Date().toISOString(),
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PREFERENCES_UPDATED_EVENT));
      }
    } else if (
      typeof payload.preferences.financeCycleStartDay === 'number' &&
      payload.preferences.financeCycleStartDay >= 1
    ) {
      const existingPrefEntry = await db.get('app_meta', 'preferences');
      const currentPrefs = (existingPrefEntry?.value as AppPreferences | undefined) ?? {
        theme: 'system',
        disabledModules: [],
      };
      const nextPrefs: AppPreferences = {
        ...currentPrefs,
        financeCycleStartDay: sanitizeCycleStartDay(
          payload.preferences.financeCycleStartDay,
        ),
      };
      await db.put('app_meta', {
        key: 'preferences',
        value: nextPrefs,
        updatedAt: new Date().toISOString(),
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PREFERENCES_UPDATED_EVENT));
      }
    }
  }

  for (const storeName of touchedStores) {
    emitStorageChange({ storeName, source: 'local' });
  }

  return { importedCount, updatedCount, skippedCount };
}
