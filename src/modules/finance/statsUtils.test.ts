import { describe, expect, it } from 'vitest';
import type {
  FinanceExpense,
  FinanceInvestmentSnapshot,
  FinanceRecurringItem,
} from '@/core/types/entities';
import {
  computeCategoryAverages,
  computeMonthComparison,
  computeMonthlyExpenseSeries,
  computeNetWorthSeries,
  formatFinanceAnalysisExport,
  getPeriodMonthKeys,
} from './statsUtils';

const META = {
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  deletedAt: null,
  syncStatus: 'local' as const,
  schemaVersion: 1,
};

const EXPENSES: FinanceExpense[] = [
  { ...META, id: 'e1', month: '2026-10', amount: 100, category: 'Almoço' },
  { ...META, id: 'e2', month: '2026-11', amount: 200, category: 'Almoço' },
  { ...META, id: 'e3', month: '2026-11', amount: 100, category: 'Locomoção' },
  { ...META, id: 'e4', month: '2026-12', amount: 150, category: 'Almoço' },
  { ...META, id: 'e5', month: '2026-12', amount: 250, category: 'Lazer', note: 'viagem' },
];

const RECURRING: FinanceRecurringItem[] = [
  {
    ...META,
    id: 'r1',
    name: 'Academia',
    amount: 90,
    frequency: 'monthly',
    billingDay: 28,
    active: true,
  },
  {
    ...META,
    id: 'r2',
    name: 'Streaming Anual',
    amount: 120,
    frequency: 'annual',
    billingMonth: 12,
    active: true,
  },
];

const SNAPSHOTS: FinanceInvestmentSnapshot[] = [
  {
    ...META,
    id: 's1',
    month: '2026-11',
    recordedAt: '2026-11-15T00:00:00.000Z',
    entries: [{ id: 'a1', group: 'Reserva', asset: 'Selic', amount: 5000 }],
  },
  {
    ...META,
    id: 's2',
    month: '2026-12',
    recordedAt: '2026-12-15T00:00:00.000Z',
    entries: [
      { id: 'a2', group: 'Reserva', asset: 'Selic', amount: 5200 },
      { id: 'a3', group: 'Investido', asset: 'ETF', amount: 3000 },
    ],
  },
];

describe('Finance statsUtils', () => {
  it('builds period month key arrays for fixed windows and all history', () => {
    expect(getPeriodMonthKeys(['2026-10'], '3m', '2026-12')).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(getPeriodMonthKeys(['2026-10', '2026-12'], 'all', '2026-12')).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
  });

  it('computes monthly expense series with deltas from previous month', () => {
    const series = computeMonthlyExpenseSeries(EXPENSES, [
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(series.map((p) => p.total)).toEqual([100, 300, 400]);
    expect(series.map((p) => p.deltaFromPrev)).toEqual([null, 200, 100]);
  });

  it('computes category averages across active months', () => {
    const rows = computeCategoryAverages(EXPENSES, [
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    // Grand total = 800, 3 active months
    const almoco = rows.find((r) => r.category === 'Almoço')!;
    expect(almoco.total).toBe(450);
    expect(almoco.averagePerMonth).toBe(150);
    expect(almoco.monthsActive).toBe(3);
    expect(almoco.percent).toBe(56.3);
  });

  it('computes month-over-month comparison and per-category deltas', () => {
    const cmp = computeMonthComparison(EXPENSES, '2026-12');
    expect(cmp.currentTotal).toBe(400);
    expect(cmp.previousTotal).toBe(300);
    expect(cmp.delta).toBe(100);
    expect(cmp.percentChange).toBe(33.3);

    const lazer = cmp.categories.find((c) => c.category === 'Lazer')!;
    expect(lazer.delta).toBe(250);
    const almoco = cmp.categories.find((c) => c.category === 'Almoço')!;
    expect(almoco.delta).toBe(-50);
  });

  it('computes net worth series and excludes investments from export unless requested', () => {
    const nw = computeNetWorthSeries(SNAPSHOTS, ['2026-11', '2026-12']);
    expect(nw.map((p) => p.total)).toEqual([5000, 8200]);

    const expenseSeries = computeMonthlyExpenseSeries(EXPENSES, [
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    const categoryAverages = computeCategoryAverages(EXPENSES, [
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    const comparison = computeMonthComparison(EXPENSES, '2026-12');

    const withoutInv = formatFinanceAnalysisExport({
      periodLabel: '3 meses',
      currentMonth: '2026-12',
      expenseSeries,
      categoryAverages,
      comparison,
      recurringItems: RECURRING,
      currentMonthExpenses: EXPENSES.filter((e) => e.month === '2026-12'),
      netWorthSeries: nw,
      includeInvestments: false,
    });
    expect(withoutInv).toContain('# Resumo Financeiro');
    expect(withoutInv).toContain('Lazer');
    expect(withoutInv).not.toContain('Evolução patrimonial');
    expect(withoutInv).not.toContain('8.200');

    const withInv = formatFinanceAnalysisExport({
      periodLabel: '3 meses',
      currentMonth: '2026-12',
      expenseSeries,
      categoryAverages,
      comparison,
      recurringItems: RECURRING,
      currentMonthExpenses: EXPENSES.filter((e) => e.month === '2026-12'),
      netWorthSeries: nw,
      includeInvestments: true,
    });
    expect(withInv).toContain('## Evolução patrimonial');
    expect(withInv).toContain('8.200,00');
  });
});
