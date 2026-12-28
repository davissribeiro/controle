import type {
  FinanceInvestmentSnapshot,
  FinanceSettlementItem,
  FinanceSettlementPerson,
} from '@/core/types/entities';
import { formatCurrencyBrl, formatMonthKeyPtBr } from './utils';

export const DEFAULT_INVESTMENT_GROUPS = [
  'Reserva',
  'Investido',
  'Fluxo de caixa',
  'Apostas',
] as const;

export interface SettlementSummary {
  allowance: number;
  creditsTotal: number;
  debitsTotal: number;
  netBalance: number;
  installmentsCount: number;
  allSettled: boolean;
}

/**
 * Calculates net balance for a person in a given month:
 * positive = you receive (or have credit), negative = you owe/pay.
 */
export function computeSettlementSummary(
  person: Pick<FinanceSettlementPerson, 'allowanceAmount'>,
  items: FinanceSettlementItem[],
): SettlementSummary {
  const allowance =
    typeof person.allowanceAmount === 'number' &&
    Number.isFinite(person.allowanceAmount)
      ? person.allowanceAmount
      : 0;

  let creditsTotal = allowance > 0 ? allowance : 0;
  let debitsTotal = allowance < 0 ? Math.abs(allowance) : 0;
  let installmentsCount = 0;

  for (const item of items) {
    if (item.direction === 'credit') {
      creditsTotal += item.amount;
    } else {
      debitsTotal += item.amount;
    }
    if (item.installmentsRemaining && item.installmentsRemaining > 1) {
      installmentsCount += 1;
    }
  }

  creditsTotal = Math.round(creditsTotal * 100) / 100;
  debitsTotal = Math.round(debitsTotal * 100) / 100;
  const netBalance = Math.round((creditsTotal - debitsTotal) * 100) / 100;
  const allSettled = items.length > 0 && items.every((item) => item.settled);

  return {
    allowance,
    creditsTotal,
    debitsTotal,
    netBalance,
    installmentsCount,
    allSettled,
  };
}

export function formatSignedCurrencyBrl(value: number): string {
  if (value === 0) return formatCurrencyBrl(0);
  const absFormatted = formatCurrencyBrl(Math.abs(value));
  return value > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

export function formatSettlementDayWindow(
  person: Pick<FinanceSettlementPerson, 'settlementDayMin' | 'settlementDayMax'>,
): string {
  const min = String(person.settlementDayMin).padStart(2, '0');
  const max = String(person.settlementDayMax).padStart(2, '0');
  return min === max ? `Dia ${min}` : `Dias ${min}–${max}`;
}

/**
 * Generates a clean shareable text summary matching the user's monthly settlement format.
 */
export function formatSettlementShareText(
  person: FinanceSettlementPerson,
  monthKey: string,
  items: FinanceSettlementItem[],
): string {
  const summary = computeSettlementSummary(person, items);
  const lines: string[] = [
    `Acertos ${person.name} — ${formatMonthKeyPtBr(monthKey)}`,
    '',
  ];

  if (summary.allowance !== 0) {
    const label = person.allowanceLabel?.trim() || 'auxílio';
    lines.push(`${formatSignedCurrencyBrl(summary.allowance)} ${label}`);
    lines.push('');
  }

  const installmentItems = items.filter(
    (item) => item.installmentsRemaining && item.installmentsRemaining > 0,
  );
  const singleItems = items.filter(
    (item) => !item.installmentsRemaining || item.installmentsRemaining <= 0,
  );

  const formatItemLine = (item: FinanceSettlementItem): string => {
    const sign = item.direction === 'credit' ? '+' : '-';
    const val = formatCurrencyBrl(item.amount);
    const datePart = item.occurredOn
      ? ` (${item.occurredOn.split('-').slice(1).reverse().join('/')})`
      : '';
    const instPart =
      item.installmentsRemaining && item.installmentsRemaining > 0
        ? ` x${item.installmentsRemaining}`
        : '';
    return `${sign}${val} ${item.description}${datePart}${instPart}`;
  };

  if (installmentItems.length > 0) {
    for (const item of installmentItems) {
      lines.push(formatItemLine(item));
    }
    lines.push('');
  }

  if (singleItems.length > 0) {
    for (const item of singleItems) {
      lines.push(formatItemLine(item));
    }
    lines.push('');
  }

  lines.push(`Total: ${formatSignedCurrencyBrl(summary.netBalance)}`);
  return lines.join('\n').trim();
}

export interface RolloverCandidate {
  personId: string;
  month: string;
  direction: FinanceSettlementItem['direction'];
  amount: number;
  description: string;
  occurredOn?: string;
  installmentsRemaining: number;
  installmentsTotal: number;
  seriesId: string;
  settled: false;
}

/**
 * Pure computation of installment items from previousMonthItems that should roll into targetMonth.
 * Skips any item whose seriesId already exists in existingTargetItems (including soft-deleted records)
 * to guarantee idempotency and respect user deletions.
 */
export function computeInstallmentRollover(
  previousMonthItems: FinanceSettlementItem[],
  existingTargetItemsAll: FinanceSettlementItem[],
  targetMonth: string,
): RolloverCandidate[] {
  const existingSeriesInTarget = new Set<string>();
  for (const item of existingTargetItemsAll) {
    if (item.month === targetMonth && item.seriesId) {
      existingSeriesInTarget.add(`${item.personId}:${item.seriesId}`);
    }
  }

  const candidates: RolloverCandidate[] = [];
  for (const prev of previousMonthItems) {
    if (prev.deletedAt) continue;
    if (!prev.installmentsRemaining || prev.installmentsRemaining <= 1) continue;

    const seriesId = prev.seriesId || prev.id;
    const key = `${prev.personId}:${seriesId}`;
    if (existingSeriesInTarget.has(key)) continue;

    candidates.push({
      personId: prev.personId,
      month: targetMonth,
      direction: prev.direction,
      amount: prev.amount,
      description: prev.description,
      occurredOn: prev.occurredOn,
      installmentsRemaining: prev.installmentsRemaining - 1,
      installmentsTotal: prev.installmentsTotal ?? prev.installmentsRemaining,
      seriesId,
      settled: false,
    });
    existingSeriesInTarget.add(key);
  }

  return candidates;
}

/* ==================== Investments Helpers ==================== */

export interface InvestmentGroupSummary {
  group: string;
  total: number;
  percent: number;
  count: number;
}

export interface InvestmentSnapshotSummary {
  total: number;
  groups: InvestmentGroupSummary[];
}

export function summarizeInvestmentSnapshot(
  snapshot: FinanceInvestmentSnapshot | null,
): InvestmentSnapshotSummary {
  if (!snapshot || snapshot.entries.length === 0) {
    return { total: 0, groups: [] };
  }

  const map = new Map<string, { group: string; total: number; count: number }>();
  let total = 0;

  for (const entry of snapshot.entries) {
    const groupName = entry.group.trim() || 'Outros';
    const key = groupName.toLowerCase();
    total += entry.amount;
    const existing = map.get(key);
    if (existing) {
      existing.total = Math.round((existing.total + entry.amount) * 100) / 100;
      existing.count += 1;
    } else {
      map.set(key, {
        group: groupName,
        total: Math.round(entry.amount * 100) / 100,
        count: 1,
      });
    }
  }

  total = Math.round(total * 100) / 100;
  const orderIndex = (name: string) => {
    const idx = DEFAULT_INVESTMENT_GROUPS.findIndex(
      (g) => g.toLowerCase() === name.toLowerCase(),
    );
    return idx === -1 ? 99 : idx;
  };

  const groups = [...map.values()]
    .map((g) => ({
      ...g,
      percent: total > 0 ? Math.round((g.total / total) * 1000) / 10 : 0,
    }))
    .sort(
      (a, b) =>
        orderIndex(a.group) - orderIndex(b.group) ||
        b.total - a.total ||
        a.group.localeCompare(b.group, 'pt-BR'),
    );

  return { total, groups };
}
