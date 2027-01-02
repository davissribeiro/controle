import { describe, expect, it } from 'vitest';
import type { FinanceBill, FinanceBillCheck, FinanceExpense } from '@/core/types/entities';
import {
  calculateMonthlyEquivalent,
  getCurrentMonthKey,
  getDueMonthsForRecurring,
  isRecurringDueInMonth,
  mergeBillsWithMonthChecks,
  parseCurrencyInput,
  shiftMonthKey,
  summarizeExpensesByCategory,
} from './utils';

describe('Finance utils', () => {
  it('parses Brazilian and standard currency inputs', () => {
    expect(parseCurrencyInput('33,31')).toBe(33.31);
    expect(parseCurrencyInput('R$ 1.234,56')).toBe(1234.56);
    expect(parseCurrencyInput('166.8')).toBe(166.8);
    expect(parseCurrencyInput('   ')).toBeNull();
    expect(parseCurrencyInput('-50')).toBe('invalid');
    expect(parseCurrencyInput('abc')).toBe('invalid');
  });

  it('shifts month keys accurately across year boundaries', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2027-01', -1)).toBe('2026-12');
    expect(shiftMonthKey('2026-03', 3)).toBe('2026-06');
  });

  it('summarizes expenses by category with percentages', () => {
    const base = {
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      syncStatus: 'local' as const,
      schemaVersion: 1,
      month: '2026-12',
    };
    const expenses: FinanceExpense[] = [
      { ...base, id: '1', amount: 60, category: 'Almoço' },
      { ...base, id: '2', amount: 40, category: 'Almoço' },
      { ...base, id: '3', amount: 100, category: 'Locomoção' },
    ];
    const summary = summarizeExpensesByCategory(expenses);
    expect(summary).toHaveLength(2);
    expect(summary[0].total).toBe(100);
    expect(summary[0].percent).toBe(50);
    expect(summary[1].total).toBe(100);
    expect(summary[1].percent).toBe(50);
  });

  it('computes recurring due months and monthly equivalent', () => {
    const monthly = { amount: 33, frequency: 'monthly' as const, billingMonth: null, active: true };
    const quarterly = { amount: 90, frequency: 'quarterly' as const, billingMonth: 11, active: true };
    const annual = { amount: 120, frequency: 'annual' as const, billingMonth: 5, active: true };

    expect(calculateMonthlyEquivalent(monthly)).toBe(33);
    expect(calculateMonthlyEquivalent(quarterly)).toBe(30);
    expect(calculateMonthlyEquivalent(annual)).toBe(10);

    expect(isRecurringDueInMonth(monthly, '2026-12')).toBe(true);
    expect(isRecurringDueInMonth(quarterly, '2026-11')).toBe(true);
    expect(isRecurringDueInMonth(quarterly, '2027-02')).toBe(true);
    expect(isRecurringDueInMonth(quarterly, '2026-12')).toBe(false);
    expect(isRecurringDueInMonth(annual, '2027-05')).toBe(true);
    expect(isRecurringDueInMonth(annual, '2027-06')).toBe(false);

    expect(getDueMonthsForRecurring(quarterly)).toBe('Fev, Mai, Ago, Nov');
    expect(getDueMonthsForRecurring(annual)).toBe('Maio');
  });

  it('resets bill paid status naturally when switching to another month', () => {
    const bills: FinanceBill[] = [
      {
        id: 'b1',
        name: 'Internet',
        dueDay: 10,
        active: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        syncStatus: 'local',
        schemaVersion: 1,
      },
    ];
    const checks: FinanceBillCheck[] = [
      {
        id: 'c1',
        billId: 'b1',
        month: '2026-12',
        paid: true,
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
        syncStatus: 'local',
        schemaVersion: 1,
      },
    ];

    expect(mergeBillsWithMonthChecks(bills, checks, '2026-12')[0].paid).toBe(true);
    expect(mergeBillsWithMonthChecks(bills, checks, '2027-01')[0].paid).toBe(false);
  });

  it('keeps the previous reference month before the configured financeCycleStartDay', () => {
    expect(getCurrentMonthKey(new Date(2027, 0, 2), 1)).toBe('2027-01');
    expect(getCurrentMonthKey(new Date(2027, 0, 2), 4)).toBe('2026-12');
    expect(getCurrentMonthKey(new Date(2027, 0, 3), 4)).toBe('2026-12');
    expect(getCurrentMonthKey(new Date(2027, 0, 4), 4)).toBe('2027-01');
    expect(getCurrentMonthKey(new Date(2026, 4, 3), 4)).toBe('2026-04');
    expect(getCurrentMonthKey(new Date(2026, 4, 4), 4)).toBe('2026-05');
  });
});
