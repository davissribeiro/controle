import { openControleDB } from '@/core/storage/db';
import { createId, createRepository } from '@/core/storage/repository';
import type {
  FinanceBillCheck,
  FinanceInvestmentSnapshot,
  FinanceSettlementItem,
  FinanceSettlementPerson,
  InvestmentEntry,
  SettlementDirection,
} from '@/core/types/entities';
import { computeInstallmentRollover } from './settlementsUtils';
import { shiftMonthKey } from './utils';

const peopleRepo = createRepository('finance_settlement_people');
const itemsRepo = createRepository('finance_settlement_items');
const billChecksRepo = createRepository('finance_bill_checks');
const investmentsRepo = createRepository('finance_investments');

export interface SavePersonInput {
  name: string;
  settlementDayMin: number;
  settlementDayMax: number;
  hasAllowance?: boolean;
  allowanceAmount?: number | null;
  allowanceLabel?: string;
  active?: boolean;
}

export interface SaveSettlementItemInput {
  personId: string;
  month: string;
  direction: SettlementDirection;
  amount: number;
  description: string;
  occurredOn?: string;
  installmentsRemaining?: number | null;
  installmentsTotal?: number | null;
  settled?: boolean;
}

export interface SaveInvestmentEntryInput {
  id?: string;
  group: string;
  asset: string;
  amount: number;
  currency?: 'BRL' | 'USD';
  pendingValue?: boolean;
  recordedOn?: string;
  note?: string;
}

export function settlementBillCheckId(personId: string, monthKey: string): string {
  return `settlement_paid:${personId}:${monthKey}`;
}

export const settlementsRepository = {
  async listPeople(): Promise<FinanceSettlementPerson[]> {
    const all = await peopleRepo.list();
    return all
      .filter((p) => p.active)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },

  async savePerson(
    input: SavePersonInput,
    editingId?: string,
  ): Promise<FinanceSettlementPerson> {
    const min = Math.min(input.settlementDayMin, input.settlementDayMax);
    const max = Math.max(input.settlementDayMin, input.settlementDayMax);
    const hasAllowance =
      input.hasAllowance ?? (input.allowanceAmount != null && input.allowanceAmount !== 0);
    const payload = {
      name: input.name.trim(),
      settlementDayMin: min,
      settlementDayMax: max,
      hasAllowance,
      allowanceAmount: hasAllowance ? input.allowanceAmount ?? null : null,
      allowanceLabel: hasAllowance
        ? input.allowanceLabel?.trim() || 'auxílio'
        : undefined,
      active: input.active ?? true,
    };

    if (editingId) {
      const updated = await peopleRepo.update(editingId, payload);
      if (updated) return updated;
    }
    return peopleRepo.create(payload);
  },

  async removePerson(id: string): Promise<boolean> {
    return peopleRepo.softDelete(id);
  },

  /**
   * Lists items for targetMonth, automatically rolling over any unrolled installments
   * (installmentsRemaining > 1) from the immediately preceding month in an idempotent way.
   */
  async listItemsForMonthWithRollover(
    targetMonth: string,
  ): Promise<FinanceSettlementItem[]> {
    const prevMonth = shiftMonthKey(targetMonth, -1);
    const allIncludingDeleted = await itemsRepo.listAllIncludingDeleted();

    const prevItems = allIncludingDeleted.filter(
      (item) => item.month === prevMonth && !item.deletedAt,
    );
    const targetItemsAll = allIncludingDeleted.filter(
      (item) => item.month === targetMonth,
    );

    const candidates = computeInstallmentRollover(
      prevItems,
      targetItemsAll,
      targetMonth,
    );

    if (candidates.length > 0) {
      for (const candidate of candidates) {
        await itemsRepo.create(candidate);
      }
    }

    const db = await openControleDB();
    const fresh = await db.getAllFromIndex(
      'finance_settlement_items',
      'by_month',
      targetMonth,
    );
    return fresh
      .filter((item) => !item.deletedAt)
      .sort((a, b) => {
        const aInst = a.installmentsRemaining ? 0 : 1;
        const bInst = b.installmentsRemaining ? 0 : 1;
        if (aInst !== bInst) return aInst - bInst;
        return (a.occurredOn ?? a.createdAt).localeCompare(
          b.occurredOn ?? b.createdAt,
        );
      });
  },

  async saveItem(
    input: SaveSettlementItemInput,
    editingId?: string,
  ): Promise<FinanceSettlementItem> {
    const hasInstallments =
      typeof input.installmentsRemaining === 'number' &&
      input.installmentsRemaining > 0;

    if (editingId) {
      const existing = await itemsRepo.getById(editingId);
      const updated = await itemsRepo.update(editingId, {
        personId: input.personId,
        month: input.month,
        direction: input.direction,
        amount: input.amount,
        description: input.description.trim(),
        occurredOn: input.occurredOn?.trim() || undefined,
        installmentsRemaining: hasInstallments
          ? input.installmentsRemaining
          : null,
        installmentsTotal: hasInstallments
          ? input.installmentsTotal ?? input.installmentsRemaining
          : null,
        seriesId: hasInstallments
          ? existing?.seriesId || editingId
          : null,
        settled: input.settled ?? existing?.settled ?? false,
      });
      if (updated) return updated;
    }

    const id = createId();
    return itemsRepo.create({
      id,
      personId: input.personId,
      month: input.month,
      direction: input.direction,
      amount: input.amount,
      description: input.description.trim(),
      occurredOn: input.occurredOn?.trim() || undefined,
      installmentsRemaining: hasInstallments ? input.installmentsRemaining : null,
      installmentsTotal: hasInstallments
        ? input.installmentsTotal ?? input.installmentsRemaining
        : null,
      seriesId: hasInstallments ? id : null,
      settled: input.settled ?? false,
    });
  },

  async removeItem(id: string): Promise<boolean> {
    return itemsRepo.softDelete(id);
  },

  /**
   * Monthly settled status for a person — stored in finance_bill_checks so it
   * integrates directly with Contas Pessoais and automatically resets each month.
   */
  async togglePersonMonthSettled(
    personId: string,
    monthKey: string,
  ): Promise<FinanceBillCheck> {
    const checkId = settlementBillCheckId(personId, monthKey);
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
      billId: `settlement:${personId}`,
      month: monthKey,
      paid: true,
      paidAt: new Date().toISOString(),
    });
  },

  async isPersonSettledInMonth(
    personId: string,
    monthKey: string,
  ): Promise<boolean> {
    const check = await billChecksRepo.getById(
      settlementBillCheckId(personId, monthKey),
    );
    return Boolean(check?.paid);
  },
};

export const investmentsRepository = {
  async listSnapshotsDesc(): Promise<FinanceInvestmentSnapshot[]> {
    const all = await investmentsRepo.list();
    return all.sort((a, b) => b.month.localeCompare(a.month));
  },

  async getSnapshotByMonth(
    monthKey: string,
  ): Promise<FinanceInvestmentSnapshot | null> {
    const db = await openControleDB();
    const list = await db.getAllFromIndex(
      'finance_investments',
      'by_month',
      monthKey,
    );
    return list.find((s) => !s.deletedAt) ?? null;
  },

  async upsertEntry(
    monthKey: string,
    input: SaveInvestmentEntryInput,
  ): Promise<FinanceInvestmentSnapshot> {
    const existing = await this.getSnapshotByMonth(monthKey);
    const now = new Date().toISOString();
    const entry: InvestmentEntry = {
      id: input.id ?? createId(),
      group: input.group.trim() || 'Investido',
      asset: input.asset.trim(),
      amount: input.amount,
      currency: input.currency ?? 'BRL',
      pendingValue: input.pendingValue ?? false,
      recordedOn: input.recordedOn?.trim() || undefined,
      note: input.note?.trim() || undefined,
    };

    if (existing) {
      const idx = existing.entries.findIndex((e) => e.id === entry.id);
      const nextEntries =
        idx >= 0
          ? existing.entries.map((e) => (e.id === entry.id ? entry : e))
          : [...existing.entries, entry];

      const updated = await investmentsRepo.update(existing.id, {
        entries: nextEntries,
        recordedAt: now,
      });
      return updated!;
    }

    return investmentsRepo.create({
      month: monthKey,
      recordedAt: now,
      entries: [entry],
    });
  },

  async removeEntry(
    monthKey: string,
    entryId: string,
  ): Promise<FinanceInvestmentSnapshot | null> {
    const existing = await this.getSnapshotByMonth(monthKey);
    if (!existing) return null;
    const nextEntries = existing.entries.filter((e) => e.id !== entryId);
    return investmentsRepo.update(existing.id, {
      entries: nextEntries,
      recordedAt: new Date().toISOString(),
    });
  },

  /**
   * Copies asset structure (groups, asset names, currencies) from the most recent
   * previous month snapshot into targetMonth with blank values and empty check dates.
   */
  async copyFromLatestPreviousMonth(
    targetMonth: string,
  ): Promise<FinanceInvestmentSnapshot | null> {
    const all = await this.listSnapshotsDesc();
    const source = all.find(
      (snap) => snap.month < targetMonth && snap.entries.length > 0,
    );
    if (!source) return null;

    const existingTarget = await this.getSnapshotByMonth(targetMonth);
    const clonedEntries: InvestmentEntry[] = source.entries.map((e) => ({
      id: createId(),
      group: e.group,
      asset: e.asset,
      currency: e.currency ?? 'BRL',
      amount: 0,
      pendingValue: true,
      recordedOn: undefined,
    }));

    const now = new Date().toISOString();
    if (existingTarget) {
      return investmentsRepo.update(existingTarget.id, {
        entries: [...existingTarget.entries, ...clonedEntries],
        recordedAt: now,
      });
    }

    return investmentsRepo.create({
      month: targetMonth,
      recordedAt: now,
      entries: clonedEntries,
    });
  },
};
