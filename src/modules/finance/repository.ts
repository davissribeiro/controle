import { openControleDB } from '@/core/storage/db';
import { createRepository } from '@/core/storage/repository';
import type {
  FinanceBill,
  FinanceBillCheck,
  FinanceCategory,
  FinanceExpense,
  FinanceRecurringItem,
  RecurringFrequency,
} from '@/core/types/entities';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  normalizeCategoryName,
} from './utils';

const expensesRepo = createRepository('finance_expenses');
const categoriesRepo = createRepository('finance_categories');
const billsRepo = createRepository('finance_bills');
const billChecksRepo = createRepository('finance_bill_checks');
const recurringRepo = createRepository('finance_recurring');

export interface SaveExpenseInput {
  month: string;
  date?: string;
  amount: number;
  category: string;
  note?: string;
}

export interface SaveBillInput {
  name: string;
  dueDay?: number | null;
  defaultAmount?: number | null;
  note?: string;
  active?: boolean;
}

export interface SaveRecurringInput {
  name: string;
  amount: number;
  frequency: RecurringFrequency;
  billingDay?: number | null;
  billingMonth?: number | null;
  note?: string;
  active?: boolean;
  isFixedMonthly?: boolean;
}

export const financeRepository = {
  /* ==================== Categories ==================== */
  async listCategories(): Promise<string[]> {
    const custom = await categoriesRepo.list();
    const map = new Map<string, string>();
    for (const def of DEFAULT_EXPENSE_CATEGORIES) {
      map.set(def.toLowerCase(), def);
    }
    for (const cat of custom) {
      const normalized = normalizeCategoryName(cat.name);
      if (normalized && !map.has(normalized.toLowerCase())) {
        map.set(normalized.toLowerCase(), normalized);
      }
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  },

  async ensureCategory(rawName: string): Promise<FinanceCategory | null> {
    const normalized = normalizeCategoryName(rawName);
    if (!normalized) return null;

    const isDefault = DEFAULT_EXPENSE_CATEGORIES.some(
      (def) => def.toLowerCase() === normalized.toLowerCase(),
    );
    if (isDefault) return null;

    const db = await openControleDB();
    const existing = await db.getFromIndex(
      'finance_categories',
      'by_name',
      normalized,
    );
    if (existing) {
      if (existing.deletedAt) {
        return categoriesRepo.upsert({ ...existing, deletedAt: null });
      }
      return existing;
    }

    return categoriesRepo.create({
      name: normalized,
      isCustom: true,
    });
  },

  /* ==================== Expenses ==================== */
  async listAllExpenses(): Promise<FinanceExpense[]> {
    const all = await expensesRepo.list();
    return all.sort((a, b) => {
      const da = a.date ?? a.month;
      const db = b.date ?? b.month;
      return db.localeCompare(da);
    });
  },

  async listExpensesByMonth(monthKey: string): Promise<FinanceExpense[]> {
    const all = await expensesRepo.list();
    return all
      .filter((e) => e.month === monthKey)
      .sort((a, b) => {
        const da = a.date ?? a.createdAt;
        const db = b.date ?? b.createdAt;
        return db.localeCompare(da);
      });
  },

  async saveExpense(
    input: SaveExpenseInput,
    editingId?: string,
  ): Promise<FinanceExpense> {
    const category = normalizeCategoryName(input.category) || 'Outros';
    await this.ensureCategory(category);

    const payload = {
      month: input.month,
      date: input.date?.trim() || undefined,
      amount: input.amount,
      category,
      note: input.note?.trim() || undefined,
    };

    if (editingId) {
      const updated = await expensesRepo.update(editingId, payload);
      if (updated) return updated;
    }
    return expensesRepo.create(payload);
  },

  async removeExpense(id: string): Promise<boolean> {
    return expensesRepo.softDelete(id);
  },

  /* ==================== Fixed Bills & Monthly Checks ==================== */
  async listBills(): Promise<FinanceBill[]> {
    return billsRepo.list();
  },

  async saveBill(input: SaveBillInput, editingId?: string): Promise<FinanceBill> {
    const payload = {
      name: input.name.trim(),
      dueDay: input.dueDay ?? null,
      defaultAmount: input.defaultAmount ?? null,
      note: input.note?.trim() || undefined,
      active: input.active ?? true,
    };

    if (editingId) {
      const updated = await billsRepo.update(editingId, payload);
      if (updated) return updated;
    }
    return billsRepo.create(payload);
  },

  async removeBill(id: string): Promise<boolean> {
    return billsRepo.softDelete(id);
  },

  async listBillChecksByMonth(monthKey: string): Promise<FinanceBillCheck[]> {
    const db = await openControleDB();
    const rows = await db.getAllFromIndex(
      'finance_bill_checks',
      'by_month',
      monthKey,
    );
    return rows.filter((row) => !row.deletedAt);
  },

  async toggleBillPaid(
    billId: string,
    monthKey: string,
  ): Promise<FinanceBillCheck> {
    const checkId = `billcheck:${billId}:${monthKey}`;
    const existing = await billChecksRepo.getById(checkId);

    if (existing) {
      const nextPaid = !existing.paid;
      const updated = await billChecksRepo.update(checkId, {
        paid: nextPaid,
        paidAt: nextPaid ? new Date().toISOString() : null,
      });
      return updated!;
    }

    return billChecksRepo.create({
      id: checkId,
      billId,
      month: monthKey,
      paid: true,
      paidAt: new Date().toISOString(),
    });
  },

  /* ==================== Expense Month Audit Flags ==================== */
  async listAuditedMonths(): Promise<Set<string>> {
    const allChecks = await billChecksRepo.list();
    const audited = new Set<string>();
    for (const check of allChecks) {
      if (check.billId === 'expense_audit' && check.paid && !check.deletedAt) {
        audited.add(check.month);
      }
    }
    return audited;
  },

  async toggleMonthAudited(monthKey: string): Promise<FinanceBillCheck> {
    const checkId = `expense_audit:${monthKey}`;
    const existing = await billChecksRepo.getById(checkId);
    if (existing) {
      const nextAudited = !existing.paid;
      const updated = await billChecksRepo.update(checkId, {
        paid: nextAudited,
        paidAt: nextAudited ? new Date().toISOString() : null,
      });
      return updated!;
    }
    return billChecksRepo.create({
      id: checkId,
      billId: 'expense_audit',
      month: monthKey,
      paid: true,
      paidAt: new Date().toISOString(),
    });
  },

  /* ==================== Recurring Items ==================== */
  async listRecurring(): Promise<FinanceRecurringItem[]> {
    const all = await recurringRepo.list();
    return all.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },

  async saveRecurring(
    input: SaveRecurringInput,
    editingId?: string,
  ): Promise<FinanceRecurringItem> {
    const payload = {
      name: input.name.trim(),
      amount: input.amount,
      frequency: input.frequency,
      billingDay: input.billingDay ?? null,
      billingMonth:
        input.frequency === 'monthly' ? null : input.billingMonth ?? null,
      note: input.note?.trim() || undefined,
      active: input.active ?? true,
      isFixedMonthly:
        input.frequency === 'monthly'
          ? Boolean(input.isFixedMonthly)
          : undefined,
    };

    if (editingId) {
      const updated = await recurringRepo.update(editingId, payload);
      if (updated) return updated;
    }
    return recurringRepo.create(payload);
  },

  async toggleRecurringActive(id: string): Promise<FinanceRecurringItem | null> {
    const existing = await recurringRepo.getById(id);
    if (!existing) return null;
    return recurringRepo.update(id, { active: !existing.active });
  },

  async removeRecurring(id: string): Promise<boolean> {
    return recurringRepo.softDelete(id);
  },
};
