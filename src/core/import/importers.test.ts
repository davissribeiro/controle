import { afterEach, describe, expect, it } from 'vitest';
import { deleteControleDB } from '@/core/storage/db';
import { healthRepository } from '@/modules/health/repository';
import { financeRepository } from '@/modules/finance/repository';
import { saveInvestmentsLock, getInvestmentsLockConfig } from '@/modules/finance/lock';
import { parseHealthText } from './healthParser';
import {
  expenseDedupeKey,
  parseFinanceText,
} from './financeParser';
import {
  exportFullBackupJson,
  restoreFullBackupJson,
  validateBackupJson,
} from './backup';

afterEach(async () => {
  await deleteControleDB();
});

const SYNTHETIC_HEALTH_FIXTURE = `
/
Peso:
Sono: h-h
Manhã:
Almoço:
Tarde:
Noite:
Exercício:

-------
02/01
Peso: 70,25kg
Sono: 01h-07h30
Manhã: Aveia com fruta
Almoço: Arroz e legumes
Tarde: pulei
Noite: Sopa leve
Exercício: Corrida + Ciclismo (10km)

31/12 -69,8 kg (pesagem à tarde)
Sono: 02h30-10h (acordei cedo)
Comida:
Manhã: Pulei.
Almoço:Prato executivo
Tarde: Fruta
Noite: Sanduíche
Exercício: Descanso.
`;

const SYNTHETIC_FINANCE_FIXTURE = `
Acertos Pessoa A

+ x auxilio

-12,50 Item Parcelado A (10-10) x3
-40,00 Item Parcelado B (15-11)x4

-25 Item Avulso (11-12)
+100 Reembolso (20-12)

Total: +x


Anotações gastos
33,31 - saúde
164,21 - lazer (2x)
9,28 locomoção
28 - almoço (só 12 meu)

Contas Pessoais
Operadora (10)
Cartão Principal (15)
Loja Exemplo

Recorrente:
Chip Dados (dia 06/11) - 85 trimestral
Esportes - 170 (anual - abril)
Clube 166,8 (anual - 08/05)
Academia - 33 (Mensal - dia 28)

Investimento
Dez
Reserva
1500 Tesouro A (14-12)
Investido
X Fundo B (14-12)
`;

describe('Health text parser (synthetic fixture)', () => {
  it('parses template header, year rollover, inline/separate weights, sleep notes, skipped meals, and rest/multi activities', () => {
    const res = parseHealthText(SYNTHETIC_HEALTH_FIXTURE, {
      referenceYear: 2027,
      existingDates: new Set(['2027-01-02']),
    });

    expect(res.entries).toHaveLength(2);

    const jan2 = res.entries[0];
    expect(jan2.date).toBe('2027-01-02');
    expect(jan2.isDuplicate).toBe(true);
    expect(jan2.selected).toBe(false);
    expect(jan2.weightKg).toBe(70.25);
    expect(jan2.sleepStart).toBe('01:00');
    expect(jan2.sleepEnd).toBe('07:30');
    expect(jan2.sleepMinutes).toBe(390);
    expect(jan2.meals.afternoon.skipped).toBe(true);
    expect(jan2.exercise.isRest).toBe(false);
    expect(jan2.exercise.activities).toEqual(['Corrida', 'Ciclismo (10km)']);

    const dec31 = res.entries[1];
    expect(dec31.date).toBe('2026-12-31'); // year rolled back across Jan -> Dec
    expect(dec31.isDuplicate).toBe(false);
    expect(dec31.selected).toBe(true);
    expect(dec31.weightKg).toBe(69.8);
    expect(dec31.weightNote).toBe('pesagem à tarde');
    expect(dec31.sleepMinutes).toBe(450);
    expect(dec31.sleepNote).toBe('acordei cedo');
    expect(dec31.meals.morning.skipped).toBe(true);
    expect(dec31.meals.lunch.text).toBe('Prato executivo');
    expect(dec31.exercise.isRest).toBe(true);
  });
});

describe('Finance text parser (synthetic fixture)', () => {
  it('parses all five sections with installments, hyphen-optional expenses, recurring frequencies, and deduplication', () => {
    const dedupeExpense = expenseDedupeKey('2026-12', 33.31, 'Saúde');
    const res = parseFinanceText(SYNTHETIC_FINANCE_FIXTURE, {
      targetMonth: '2026-12',
      dedupe: {
        expenseKeys: new Set([dedupeExpense]),
        billNames: new Set(['operadora']),
      },
    });

    // Settlements
    expect(res.settlements).toHaveLength(1);
    const person = res.settlements[0];
    expect(person.name).toBe('Pessoa A');
    expect(person.allowanceNeedsValue).toBe(true);
    expect(person.items).toHaveLength(4);
    expect(person.items[0]).toMatchObject({
      direction: 'debit',
      amount: 12.5,
      description: 'Item Parcelado A',
      installmentsRemaining: 3,
      occurredOn: '2026-10-10',
    });
    expect(person.items[1]).toMatchObject({
      direction: 'debit',
      amount: 40,
      description: 'Item Parcelado B',
      installmentsRemaining: 4,
    });
    expect(person.items[3]).toMatchObject({
      direction: 'credit',
      amount: 100,
      description: 'Reembolso',
    });

    // Expenses (with & without hyphen + dedupe)
    expect(res.expenses).toHaveLength(4);
    expect(res.expenses[0]).toMatchObject({
      amount: 33.31,
      category: 'Saúde',
      isDuplicate: true,
      selected: false,
    });
    expect(res.expenses[1]).toMatchObject({
      amount: 164.21,
      category: 'Lazer',
      note: '2x',
    });
    expect(res.expenses[2]).toMatchObject({
      amount: 9.28,
      category: 'Locomoção',
    });

    // Bills
    expect(res.bills).toHaveLength(3);
    expect(res.bills[0]).toMatchObject({
      name: 'Operadora',
      dueDay: 10,
      isDuplicate: true,
      selected: false,
    });
    expect(res.bills[2]).toMatchObject({ name: 'Loja Exemplo', dueDay: null });

    // Recurring
    expect(res.recurring).toHaveLength(4);
    expect(res.recurring[0]).toMatchObject({
      name: 'Chip Dados',
      amount: 85,
      frequency: 'quarterly',
      billingDay: 6,
      billingMonth: 11,
    });
    expect(res.recurring[1]).toMatchObject({
      name: 'Esportes',
      amount: 170,
      frequency: 'annual',
      billingMonth: 4,
    });
    expect(res.recurring[2]).toMatchObject({
      name: 'Clube',
      amount: 166.8,
      frequency: 'annual',
      billingDay: 8,
      billingMonth: 5,
    });
    expect(res.recurring[3]).toMatchObject({
      name: 'Academia',
      amount: 33,
      frequency: 'monthly',
      billingDay: 28,
    });

    // Investments
    expect(res.investments).toHaveLength(2);
    expect(res.investments[0]).toMatchObject({
      month: '2026-12',
      group: 'Reserva',
      asset: 'Tesouro A',
      amount: 1500,
      needsAmount: false,
      selected: true,
    });
    expect(res.investments[1]).toMatchObject({
      group: 'Investido',
      asset: 'Fundo B',
      needsAmount: true,
      selected: false,
    });
  });
});

describe('Full JSON backup and restore', () => {
  it('exports, validates, merges without duplicates, and replaces while preserving PIN lock', async () => {
    await healthRepository.save({
      date: '2026-12-20',
      weightKg: 71,
      meals: {
        morning: { text: 'Fruta', skipped: false },
        lunch: { text: 'Prato', skipped: false },
        afternoon: { text: '', skipped: true },
        night: { text: 'Lanche', skipped: false },
      },
      exercise: { isRest: true, activities: [] },
    });
    await financeRepository.saveExpense({
      month: '2026-12',
      amount: 55.5,
      category: 'Almoço',
    });
    await saveInvestmentsLock('pin', '2468');

    const exported = await exportFullBackupJson();
    const jsonText = JSON.stringify(exported);

    // Invalid JSON rejected
    expect(validateBackupJson('{bad')).toMatchObject({ ok: false });
    expect(validateBackupJson(JSON.stringify({ format: 'other' }))).toMatchObject({
      ok: false,
    });

    const validated = validateBackupJson(jsonText);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    expect(validated.totalRecords).toBe(3);

    // Merge into same DB -> skips duplicates cleanly
    const mergeRes = await restoreFullBackupJson(validated.payload, 'merge');
    expect(mergeRes.importedCount).toBe(0);
    expect(mergeRes.skippedCount).toBe(3);

    // Replace into wiped DB -> restores records and preserves local PIN lock
    const replaceRes = await restoreFullBackupJson(validated.payload, 'replace');
    expect(replaceRes.importedCount).toBe(3);
    expect(await healthRepository.count()).toBe(1);
    expect((await financeRepository.listAllExpenses()).length).toBe(1);
    expect(await getInvestmentsLockConfig()).not.toBeNull();
  });
});

describe('New adjustment parser features', () => {
  it('parses compact weekly health summaries with end and start anchors', () => {
    const line = '17/01 - 85,5kg zero/andar/zero/andar/nadar/andar/nadar';
    const endRes = parseHealthText(line, {
      referenceYear: 2026,
      weeklyAnchor: 'end',
    });
    const endEntries = [...endRes.entries].sort((a, b) => a.date.localeCompare(b.date));
    expect(endRes.detectedWeeklyLines).toBe(1);
    expect(endEntries).toHaveLength(7);
    expect(endEntries[0].date).toBe('2026-01-11');
    expect(endEntries[0].exercise.isRest).toBe(true);
    expect(endEntries[6].date).toBe('2026-01-17');
    expect(endEntries[6].weightKg).toBe(85.5);
    expect(endEntries[6].exercise.activities).toEqual(['Nadar']);

    const startRes = parseHealthText(line, {
      referenceYear: 2026,
      weeklyAnchor: 'start',
    });
    const startEntries = [...startRes.entries].sort((a, b) => a.date.localeCompare(b.date));
    expect(startEntries[0].date).toBe('2026-01-17');
    expect(startEntries[0].weightKg).toBe(85.5);
    expect(startEntries[6].date).toBe('2026-01-23');
  });

  it('parses section-specific finance text without headers and detects USD investments', () => {
    const expRes = parseFinanceText('45,90 - Alimentação\n20 Transporte', {
      targetMonth: '2026-12',
      defaultSection: 'expenses',
    });
    expect(expRes.expenses).toHaveLength(2);
    expect(expRes.expenses[0]).toMatchObject({ amount: 45.9, category: 'Alimentação' });

    const invRes = parseFinanceText(
      'Reserva\n1000,00 CDB Exemplo (05/12)\nUS$ 500,00 ETF Global (05/12)',
      {
        targetMonth: '2026-12',
        defaultSection: 'investments',
      },
    );
    expect(invRes.investments).toHaveLength(2);
    expect(invRes.investments[0]).toMatchObject({ currency: 'BRL', amount: 1000 });
    expect(invRes.investments[1]).toMatchObject({
      currency: 'USD',
      amount: 500,
      asset: 'ETF Global',
    });

    const settleRes = parseFinanceText('-30,00 Item Teste (10/12) x2\n+100 Crédito', {
      targetMonth: '2026-12',
      defaultSection: 'settlements',
      defaultSettlementPersonName: 'Pessoa B',
    });
    expect(settleRes.settlements).toHaveLength(1);
    expect(settleRes.settlements[0].name).toBe('Pessoa B');
    expect(settleRes.settlements[0].items).toHaveLength(2);
  });

  it('supports merge_update restore mode preserving createdAt and parses ??/férias/gripe in compact health lines', async () => {
    const saved = await financeRepository.saveExpense({
      month: '2026-11',
      amount: 100,
      category: 'Mercado',
      note: 'Original',
    });
    const extra = await financeRepository.saveExpense({
      month: '2026-12',
      amount: 50,
      category: 'Lazer',
    });

    const exported = await exportFullBackupJson();
    exported.preferences = {
      theme: 'dark',
      disabledModules: [],
      financeCycleStartDay: 4,
    };
    exported.stores.finance_expenses = [
      {
        ...saved,
        amount: 120,
        note: 'Corrigido',
        createdAt: '2020-01-01T00:00:00.000Z',
        updatedAt: '2027-01-02T18:10:00.000Z',
      },
    ];

    const res = await restoreFullBackupJson(exported, 'merge_update');
    expect(res.updatedCount).toBe(1);

    const all = await financeRepository.listAllExpenses();
    expect(all).toHaveLength(2);
    const updatedItem = all.find((e) => e.id === saved.id)!;
    expect(updatedItem.amount).toBe(120);
    expect(updatedItem.note).toBe('Corrigido');
    expect(updatedItem.createdAt).toBe(saved.createdAt);
    expect(all.some((e) => e.id === extra.id)).toBe(true);

    const parsed = parseHealthText(
      '19/09 - ?? férias/gripe/nadar/zero/zero/zero/zero',
      { referenceYear: 2026, weeklyAnchor: 'end' },
    );
    expect(parsed.detectedWeeklyLines).toBe(1);
    const byDate = new Map(parsed.entries.map((e) => [e.date, e]));
    expect(byDate.get('2026-09-19')?.weightKg).toBeNull();
    expect(byDate.get('2026-09-13')?.exercise).toEqual({
      isRest: true,
      activities: [],
      note: 'Férias',
    });
    expect(byDate.get('2026-09-14')?.exercise).toEqual({
      isRest: true,
      activities: [],
      note: 'Gripe',
    });
    expect(byDate.get('2026-09-15')?.exercise).toEqual({
      isRest: false,
      activities: ['Nadar'],
    });
  });
});
