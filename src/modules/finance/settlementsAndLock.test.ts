import { afterEach, describe, expect, it } from 'vitest';
import { deleteControleDB } from '@/core/storage/db';
import type {
  FinanceInvestmentSnapshot,
  FinanceSettlementItem,
  FinanceSettlementPerson,
} from '@/core/types/entities';
import {
  getInvestmentsLockConfig,
  saveInvestmentsLock,
  verifyInvestmentsLock,
} from './lock';
import {
  computeInstallmentRollover,
  computeSettlementSummary,
  formatSettlementShareText,
  summarizeInvestmentSnapshot,
} from './settlementsUtils';

afterEach(async () => {
  await deleteControleDB();
});

const BASE_META = {
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  deletedAt: null,
  syncStatus: 'local' as const,
  schemaVersion: 1,
};

describe('Investments Lock (PIN & Pattern)', () => {
  it('hashes PIN with random salt and verifies attempts without storing plaintext', async () => {
    const saved = await saveInvestmentsLock('pin', '2580');

    expect(saved.type).toBe('pin');
    expect(saved.salt.length).toBeGreaterThanOrEqual(16);
    expect(saved.hash).not.toContain('2580');

    const loaded = await getInvestmentsLockConfig();
    expect(loaded).not.toBeNull();
    expect(await verifyInvestmentsLock(loaded!, '2580')).toBe(true);
    expect(await verifyInvestmentsLock(loaded!, '9999')).toBe(false);
  });

  it('validates and verifies graphical pattern lock', async () => {
    await expect(saveInvestmentsLock('pattern', '1-2-3')).rejects.toThrow(
      /pelo menos 4 pontos/i,
    );

    const saved = await saveInvestmentsLock('pattern', '1-2-5-8-9');
    expect(await verifyInvestmentsLock(saved, '1-2-5-8-9')).toBe(true);
    expect(await verifyInvestmentsLock(saved, '1-2-5-8')).toBe(false);
  });
});

describe('Settlements summary, share text, and installment rollover', () => {
  const person: FinanceSettlementPerson = {
    ...BASE_META,
    id: 'p1',
    name: 'Pais',
    settlementDayMin: 8,
    settlementDayMax: 10,
    allowanceAmount: 500,
    allowanceLabel: 'auxílio',
    active: true,
  };

  const decItems: FinanceSettlementItem[] = [
    {
      ...BASE_META,
      id: 'i1',
      personId: 'p1',
      month: '2026-12',
      direction: 'debit',
      amount: 50,
      description: 'Compra parcelada',
      occurredOn: '2026-11-21',
      installmentsRemaining: 3,
      installmentsTotal: 4,
      seriesId: 'series-1',
      settled: false,
    },
    {
      ...BASE_META,
      id: 'i2',
      personId: 'p1',
      month: '2026-12',
      direction: 'debit',
      amount: 30,
      description: 'Última parcela',
      installmentsRemaining: 1,
      installmentsTotal: 3,
      seriesId: 'series-2',
      settled: false,
    },
    {
      ...BASE_META,
      id: 'i3',
      personId: 'p1',
      month: '2026-12',
      direction: 'credit',
      amount: 100,
      description: 'Reembolso camisa',
      occurredOn: '2026-12-20',
      installmentsRemaining: null,
      installmentsTotal: null,
      seriesId: null,
      settled: false,
    },
  ];

  it('computes net balance with allowance, credits, and debits', () => {
    const summary = computeSettlementSummary(person, decItems);
    expect(summary.allowance).toBe(500);
    expect(summary.creditsTotal).toBe(600);
    expect(summary.debitsTotal).toBe(80);
    expect(summary.netBalance).toBe(520);
    expect(summary.installmentsCount).toBe(1);
  });

  it('formats shareable monthly summary text clearly', () => {
    const text = formatSettlementShareText(person, '2026-12', decItems);
    expect(text).toContain('Acertos Pais — Dezembro de 2026');
    expect(text).toContain('+R$');
    expect(text).toContain('auxílio');
    expect(text).toContain('Compra parcelada (21/11) x3');
    expect(text).toContain('Reembolso camisa (20/12)');
    expect(text).toContain('Total: +R$');
  });

  it('rolls over only installments > 1 idempotently and respects soft-deleted items', () => {
    const rolled = computeInstallmentRollover(decItems, [], '2027-01');
    expect(rolled).toHaveLength(1);
    expect(rolled[0].description).toBe('Compra parcelada');
    expect(rolled[0].installmentsRemaining).toBe(2);
    expect(rolled[0].seriesId).toBe('series-1');
    expect(rolled[0].month).toBe('2027-01');

    // Already rolled (even if user soft-deleted it in Jan) -> must NOT duplicate
    const deletedInJan: FinanceSettlementItem = {
      ...BASE_META,
      id: 'i1-jan',
      personId: 'p1',
      month: '2027-01',
      direction: 'debit',
      amount: 50,
      description: 'Compra parcelada',
      installmentsRemaining: 2,
      installmentsTotal: 4,
      seriesId: 'series-1',
      settled: false,
      deletedAt: '2027-01-02T00:00:00.000Z',
    };
    const secondRun = computeInstallmentRollover(
      decItems,
      [deletedInJan],
      '2027-01',
    );
    expect(secondRun).toHaveLength(0);
  });

  it('summarizes investment snapshots by group with percentages', () => {
    const snapshot: FinanceInvestmentSnapshot = {
      ...BASE_META,
      id: 'snap-1',
      month: '2026-12',
      recordedAt: '2026-12-14T10:00:00.000Z',
      entries: [
        { id: 'e1', group: 'Reserva', asset: 'Selic 2031', amount: 2000 },
        { id: 'e2', group: 'Investido', asset: 'WRLD11', amount: 5000 },
        { id: 'e3', group: 'Investido', asset: 'IPCA+ 2032', amount: 3000 },
      ],
    };

    const sum = summarizeInvestmentSnapshot(snapshot);
    expect(sum.total).toBe(10000);
    expect(sum.groups[0]).toMatchObject({ group: 'Reserva', total: 2000, percent: 20 });
    expect(sum.groups[1]).toMatchObject({ group: 'Investido', total: 8000, percent: 80 });
  });

  it('shows X when hasAllowance is true without value and separates USD/pending investments', () => {
    const pendingPerson: FinanceSettlementPerson = {
      ...person,
      hasAllowance: true,
      allowanceAmount: null,
    };
    const summary = computeSettlementSummary(pendingPerson, []);
    expect(summary.allowancePending).toBe(true);
    expect(formatSettlementShareText(pendingPerson, '2026-12', [])).toContain('+ X auxílio');

    const snapshot: FinanceInvestmentSnapshot = {
      ...BASE_META,
      id: 'snap-2',
      month: '2027-01',
      recordedAt: '2027-01-05T10:00:00.000Z',
      entries: [
        { id: 'e1', group: 'Reserva', asset: 'CDB A', amount: 1000, currency: 'BRL' },
        { id: 'e2', group: 'Investido', asset: 'ETF US', amount: 250, currency: 'USD' },
        { id: 'e3', group: 'Investido', asset: 'Fundo B', amount: 0, pendingValue: true },
      ],
    };
    const sum = summarizeInvestmentSnapshot(snapshot);
    expect(sum.total).toBe(1000);
    expect(sum.totalUsd).toBe(250);
    expect(sum.pendingCount).toBe(1);
  });
});
