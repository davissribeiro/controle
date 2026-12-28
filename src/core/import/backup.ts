import { DB_VERSION, openControleDB } from '@/core/storage/db';
import type {
  AppPreferences,
  DomainEntityMap,
  DomainStoreName,
} from '@/core/types/entities';

export const BACKUP_FORMAT = 'controle-backup';
export const BACKUP_VERSION = 1;

export const BACKUP_DOMAIN_STORES: readonly DomainStoreName[] = [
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

export type BackupRestoreMode = 'merge' | 'replace';

export interface RestoreResult {
  importedCount: number;
  skippedCount: number;
}

/**
 * Restores a validated backup into IndexedDB.
 * - 'merge': adds missing records without overwriting existing IDs (also checks unique indexes like health date and category name).
 * - 'replace': clears domain stores first and writes the backup cleanly.
 * Note: Investments PIN/pattern lock in app_meta is never overwritten by backup restore.
 */
export async function restoreFullBackupJson(
  payload: ControleBackupPayload,
  mode: BackupRestoreMode,
): Promise<RestoreResult> {
  const db = await openControleDB();
  let importedCount = 0;
  let skippedCount = 0;

  if (mode === 'replace') {
    for (const storeName of BACKUP_DOMAIN_STORES) {
      await db.clear(storeName);
    }
  }

  for (const storeName of BACKUP_DOMAIN_STORES) {
    const items = payload.stores[storeName] ?? [];
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object' || !('id' in rawItem)) {
        skippedCount += 1;
        continue;
      }

      if (mode === 'merge') {
        const existingById = await db.get(storeName, rawItem.id);
        if (existingById && !existingById.deletedAt) {
          skippedCount += 1;
          continue;
        }
        // Respect unique indexes in merge mode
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

      await db.put(
        storeName,
        rawItem as DomainEntityMap[typeof storeName],
      );
      importedCount += 1;
    }
  }

  if (payload.preferences && mode === 'replace') {
    await db.put('app_meta', {
      key: 'preferences',
      value: payload.preferences,
      updatedAt: new Date().toISOString(),
    });
  }

  return { importedCount, skippedCount };
}
