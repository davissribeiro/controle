import { openDB, deleteDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppMetaEntry,
  Appointment,
  FinanceBill,
  FinanceBillCheck,
  FinanceCategory,
  FinanceExpense,
  FinanceInvestmentSnapshot,
  FinanceRecurringItem,
  FinanceSettlementItem,
  FinanceSettlementPerson,
  HealthEntry,
  Note,
} from '@/core/types/entities';

export const DB_NAME = 'controle-app-db';
export const DB_VERSION = 2;

export interface ControleDBSchema extends DBSchema {
  notes: {
    key: string;
    value: Note;
    indexes: {
      by_updatedAt: string;
      by_format: string;
    };
  };
  health_entries: {
    key: string;
    value: HealthEntry;
    indexes: {
      by_date: string;
      by_updatedAt: string;
    };
  };
  appointments: {
    key: string;
    value: Appointment;
    indexes: {
      by_startAt: string;
      by_date: string;
      by_updatedAt: string;
    };
  };
  finance_expenses: {
    key: string;
    value: FinanceExpense;
    indexes: {
      by_month: string;
      by_category: string;
      by_updatedAt: string;
    };
  };
  finance_categories: {
    key: string;
    value: FinanceCategory;
    indexes: {
      by_name: string;
    };
  };
  finance_bills: {
    key: string;
    value: FinanceBill;
    indexes: {
      by_dueDay: number;
      by_updatedAt: string;
    };
  };
  finance_bill_checks: {
    key: string;
    value: FinanceBillCheck;
    indexes: {
      by_month: string;
      by_billId: string;
    };
  };
  finance_recurring: {
    key: string;
    value: FinanceRecurringItem;
    indexes: {
      by_frequency: string;
      by_updatedAt: string;
    };
  };
  finance_settlement_people: {
    key: string;
    value: FinanceSettlementPerson;
    indexes: {
      by_updatedAt: string;
    };
  };
  finance_settlement_items: {
    key: string;
    value: FinanceSettlementItem;
    indexes: {
      by_person_month: [string, string];
      by_month: string;
      by_updatedAt: string;
    };
  };
  finance_investments: {
    key: string;
    value: FinanceInvestmentSnapshot;
    indexes: {
      by_month: string;
      by_updatedAt: string;
    };
  };
  app_meta: {
    key: string;
    value: AppMetaEntry;
  };
}

let dbPromise: Promise<IDBPDatabase<ControleDBSchema>> | null = null;

export function openControleDB(): Promise<IDBPDatabase<ControleDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<ControleDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const healthStore = db.createObjectStore('health_entries', {
            keyPath: 'id',
          });
          healthStore.createIndex('by_date', 'date', { unique: true });
          healthStore.createIndex('by_updatedAt', 'updatedAt');

          const appointmentStore = db.createObjectStore('appointments', {
            keyPath: 'id',
          });
          appointmentStore.createIndex('by_startAt', 'startAt');
          appointmentStore.createIndex('by_date', 'date');
          appointmentStore.createIndex('by_updatedAt', 'updatedAt');

          const expensesStore = db.createObjectStore('finance_expenses', {
            keyPath: 'id',
          });
          expensesStore.createIndex('by_month', 'month');
          expensesStore.createIndex('by_category', 'category');
          expensesStore.createIndex('by_updatedAt', 'updatedAt');

          const categoriesStore = db.createObjectStore('finance_categories', {
            keyPath: 'id',
          });
          categoriesStore.createIndex('by_name', 'name', { unique: true });

          const billsStore = db.createObjectStore('finance_bills', {
            keyPath: 'id',
          });
          billsStore.createIndex('by_dueDay', 'dueDay');
          billsStore.createIndex('by_updatedAt', 'updatedAt');

          const billChecksStore = db.createObjectStore('finance_bill_checks', {
            keyPath: 'id',
          });
          billChecksStore.createIndex('by_month', 'month');
          billChecksStore.createIndex('by_billId', 'billId');

          const recurringStore = db.createObjectStore('finance_recurring', {
            keyPath: 'id',
          });
          recurringStore.createIndex('by_frequency', 'frequency');
          recurringStore.createIndex('by_updatedAt', 'updatedAt');

          const settlementPeopleStore = db.createObjectStore(
            'finance_settlement_people',
            { keyPath: 'id' },
          );
          settlementPeopleStore.createIndex('by_updatedAt', 'updatedAt');

          const settlementItemsStore = db.createObjectStore(
            'finance_settlement_items',
            { keyPath: 'id' },
          );
          settlementItemsStore.createIndex('by_person_month', [
            'personId',
            'month',
          ]);
          settlementItemsStore.createIndex('by_month', 'month');
          settlementItemsStore.createIndex('by_updatedAt', 'updatedAt');

          const investmentsStore = db.createObjectStore('finance_investments', {
            keyPath: 'id',
          });
          investmentsStore.createIndex('by_month', 'month');
          investmentsStore.createIndex('by_updatedAt', 'updatedAt');

          db.createObjectStore('app_meta', { keyPath: 'key' });
        }

        if (oldVersion < 2) {
          if (!db.objectStoreNames.contains('notes')) {
            const notesStore = db.createObjectStore('notes', {
              keyPath: 'id',
            });
            notesStore.createIndex('by_updatedAt', 'updatedAt');
            notesStore.createIndex('by_format', 'format');
          }
        }
      },
    });
  }
  return dbPromise;
}

export async function closeControleDB(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise;
  db.close();
  dbPromise = null;
}

export async function deleteControleDB(): Promise<void> {
  await closeControleDB();
  await deleteDB(DB_NAME);
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openControleDB();
  const entry = await db.get('app_meta', key);
  return entry ? (entry.value as T) : null;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const db = await openControleDB();
  const entry: AppMetaEntry<T> = {
    key,
    value,
    updatedAt: new Date().toISOString(),
  };
  await db.put('app_meta', entry);
}
