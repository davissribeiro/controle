import type {
  FinanceExpense,
  FinanceInvestmentSnapshot,
  FinanceRecurringItem,
} from '@/core/types/entities';
import {
  calculateMonthlyEquivalent,
  formatCurrencyBrl,
  formatMonthKeyPtBr,
  isRecurringDueInMonth,
  MONTH_NAMES_SHORT,
  shiftMonthKey,
} from './utils';
import {
  formatSignedCurrencyBrl,
  summarizeInvestmentSnapshot,
} from './settlementsUtils';

export type FinanceStatsPeriod = '3m' | '6m' | '12m' | 'all';

export const FINANCE_STATS_PERIOD_OPTIONS: Array<{
  value: FinanceStatsPeriod;
  label: string;
}> = [
  { value: '3m', label: '3 meses' },
  { value: '6m', label: '6 meses' },
  { value: '12m', label: '12 meses' },
  { value: 'all', label: 'Tudo' },
];

export function formatMonthShortPtBr(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const label = MONTH_NAMES_SHORT[(m || 1) - 1] ?? '';
  const shortYear = String(y || '').slice(-2);
  return `${label}/${shortYear}`;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Generates an ordered list of YYYY-MM month keys ending at referenceMonth
 * for fixed windows (3m, 6m, 12m), or spanning the earliest observed record to referenceMonth for 'all'.
 */
export function getPeriodMonthKeys(
  observedMonths: string[],
  period: FinanceStatsPeriod,
  referenceMonth: string,
): string[] {
  if (period === 'all') {
    const valid = observedMonths.filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
    if (valid.length === 0) return [referenceMonth];
    const startMonth = valid[0] < referenceMonth ? valid[0] : referenceMonth;
    const result: string[] = [];
    let cursor = startMonth;
    let guard = 0;
    while (cursor <= referenceMonth && guard < 120) {
      result.push(cursor);
      cursor = shiftMonthKey(cursor, 1);
      guard += 1;
    }
    return result.length > 0 ? result : [referenceMonth];
  }

  const count = period === '3m' ? 3 : period === '6m' ? 6 : 12;
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(shiftMonthKey(referenceMonth, -i));
  }
  return result;
}

export interface MonthlyExpensePoint {
  month: string;
  label: string;
  total: number;
  count: number;
  deltaFromPrev: number | null;
}

export function computeMonthlyExpenseSeries(
  expenses: FinanceExpense[],
  months: string[],
): MonthlyExpensePoint[] {
  const byMonth = new Map<string, { total: number; count: number }>();
  for (const exp of expenses) {
    const cur = byMonth.get(exp.month) ?? { total: 0, count: 0 };
    cur.total = roundMoney(cur.total + exp.amount);
    cur.count += 1;
    byMonth.set(exp.month, cur);
  }

  let prevTotal: number | null = null;
  return months.map((month) => {
    const entry = byMonth.get(month) ?? { total: 0, count: 0 };
    const delta =
      prevTotal != null ? roundMoney(entry.total - prevTotal) : null;
    prevTotal = entry.total;
    return {
      month,
      label: formatMonthShortPtBr(month),
      total: entry.total,
      count: entry.count,
      deltaFromPrev: delta,
    };
  });
}

export interface CategoryAverageRow {
  category: string;
  total: number;
  count: number;
  monthsActive: number;
  averagePerMonth: number;
  averageWhenActive: number;
  percent: number;
}

export function computeCategoryAverages(
  expenses: FinanceExpense[],
  months: string[],
): CategoryAverageRow[] {
  const monthSet = new Set(months);
  const filtered = expenses.filter((e) => monthSet.has(e.month));
  const activeMonthsCount = Math.max(
    1,
    new Set(filtered.map((e) => e.month)).size,
  );

  const map = new Map<
    string,
    { category: string; total: number; count: number; months: Set<string> }
  >();
  let grandTotal = 0;

  for (const exp of filtered) {
    const categoryName = exp.category.trim() || 'Outros';
    const key = categoryName.toLowerCase();
    grandTotal = roundMoney(grandTotal + exp.amount);
    const existing = map.get(key);
    if (existing) {
      existing.total = roundMoney(existing.total + exp.amount);
      existing.count += 1;
      existing.months.add(exp.month);
    } else {
      map.set(key, {
        category: categoryName,
        total: roundMoney(exp.amount),
        count: 1,
        months: new Set([exp.month]),
      });
    }
  }

  return [...map.values()]
    .map((item) => {
      const monthsActive = item.months.size;
      return {
        category: item.category,
        total: item.total,
        count: item.count,
        monthsActive,
        averagePerMonth: roundMoney(item.total / activeMonthsCount),
        averageWhenActive: roundMoney(item.total / Math.max(1, monthsActive)),
        percent:
          grandTotal > 0 ? Math.round((item.total / grandTotal) * 1000) / 10 : 0,
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total || a.category.localeCompare(b.category, 'pt-BR'),
    );
}

export interface CategoryDelta {
  category: string;
  currentTotal: number;
  previousTotal: number;
  delta: number;
  percentChange: number | null;
}

export interface MonthComparison {
  currentMonth: string;
  previousMonth: string;
  currentTotal: number;
  previousTotal: number;
  delta: number;
  percentChange: number | null;
  categories: CategoryDelta[];
}

export function computeMonthComparison(
  expenses: FinanceExpense[],
  currentMonth: string,
): MonthComparison {
  const previousMonth = shiftMonthKey(currentMonth, -1);

  const curMap = new Map<string, { name: string; total: number }>();
  const prevMap = new Map<string, { name: string; total: number }>();
  let currentTotal = 0;
  let previousTotal = 0;

  for (const exp of expenses) {
    const name = exp.category.trim() || 'Outros';
    const key = name.toLowerCase();
    if (exp.month === currentMonth) {
      currentTotal = roundMoney(currentTotal + exp.amount);
      const item = curMap.get(key) ?? { name, total: 0 };
      item.total = roundMoney(item.total + exp.amount);
      curMap.set(key, item);
    } else if (exp.month === previousMonth) {
      previousTotal = roundMoney(previousTotal + exp.amount);
      const item = prevMap.get(key) ?? { name, total: 0 };
      item.total = roundMoney(item.total + exp.amount);
      prevMap.set(key, item);
    }
  }

  const allKeys = new Set([...curMap.keys(), ...prevMap.keys()]);
  const categories: CategoryDelta[] = [...allKeys]
    .map((key) => {
      const cur = curMap.get(key);
      const prev = prevMap.get(key);
      const curVal = cur?.total ?? 0;
      const prevVal = prev?.total ?? 0;
      const delta = roundMoney(curVal - prevVal);
      return {
        category: cur?.name ?? prev?.name ?? 'Outros',
        currentTotal: curVal,
        previousTotal: prevVal,
        delta,
        percentChange:
          prevVal > 0 ? Math.round(((curVal - prevVal) / prevVal) * 1000) / 10 : null,
      };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const delta = roundMoney(currentTotal - previousTotal);
  const percentChange =
    previousTotal > 0
      ? Math.round(((currentTotal - previousTotal) / previousTotal) * 1000) / 10
      : null;

  return {
    currentMonth,
    previousMonth,
    currentTotal,
    previousTotal,
    delta,
    percentChange,
    categories,
  };
}

export interface NetWorthPoint {
  month: string;
  label: string;
  total: number;
  totalUsd: number;
  pendingCount: number;
  groups: Array<{
    group: string;
    total: number;
    totalUsd: number;
    percent: number;
  }>;
}

export function computeNetWorthSeries(
  snapshots: FinanceInvestmentSnapshot[],
  periodMonths?: string[],
): NetWorthPoint[] {
  const monthSet = periodMonths ? new Set(periodMonths) : null;
  return [...snapshots]
    .filter((snap) => snap.entries.length > 0)
    .filter((snap) => (!monthSet ? true : monthSet.has(snap.month)))
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((snap) => {
      const summary = summarizeInvestmentSnapshot(snap);
      return {
        month: snap.month,
        label: formatMonthShortPtBr(snap.month),
        total: summary.total,
        totalUsd: summary.totalUsd,
        pendingCount: summary.pendingCount,
        groups: summary.groups.map((g) => ({
          group: g.group,
          total: g.total,
          totalUsd: g.totalUsd,
          percent: g.percent,
        })),
      };
    })
    .filter((pt) => pt.total > 0 || pt.totalUsd > 0);
}

export interface FinanceExportInput {
  periodLabel: string;
  currentMonth: string;
  expenseSeries: MonthlyExpensePoint[];
  categoryAverages: CategoryAverageRow[];
  comparison: MonthComparison;
  recurringItems: FinanceRecurringItem[];
  currentMonthExpenses: FinanceExpense[];
  netWorthSeries?: NetWorthPoint[];
  includeInvestments: boolean;
}

/**
 * Generates a clean structured Markdown summary ready to paste into AI chats
 * or external financial spreadsheets/notes.
 */
export function formatFinanceAnalysisExport(input: FinanceExportInput): string {
  const {
    periodLabel,
    currentMonth,
    expenseSeries,
    categoryAverages,
    comparison,
    recurringItems,
    currentMonthExpenses,
    netWorthSeries = [],
    includeInvestments,
  } = input;

  const activeMonths = expenseSeries.filter((p) => p.total > 0);
  const periodTotal = roundMoney(
    expenseSeries.reduce((sum, p) => sum + p.total, 0),
  );
  const monthlyAvg =
    activeMonths.length > 0 ? roundMoney(periodTotal / activeMonths.length) : 0;

  const activeRecurring = recurringItems.filter((r) => r.active);
  const recurringMonthlyEq = roundMoney(
    activeRecurring.reduce(
      (sum, item) => sum + calculateMonthlyEquivalent(item),
      0,
    ),
  );
  const recurringDueNow = roundMoney(
    activeRecurring
      .filter((item) => isRecurringDueInMonth(item, currentMonth))
      .reduce((sum, item) => sum + item.amount, 0),
  );

  const lines: string[] = [
    `# Resumo Financeiro — ${formatMonthKeyPtBr(currentMonth)}`,
    `Período analisado: ${periodLabel}`,
    '',
    '## Visão geral de gastos',
    `- Gastos no mês atual: ${formatCurrencyBrl(comparison.currentTotal)}`,
    `- Mês anterior (${formatMonthKeyPtBr(comparison.previousMonth)}): ${formatCurrencyBrl(comparison.previousTotal)}`,
    `- Variação mês a mês: ${formatSignedCurrencyBrl(comparison.delta)}${comparison.percentChange != null ? ` (${comparison.percentChange > 0 ? '+' : ''}${comparison.percentChange}%)` : ''}`,
    `- Total no período: ${formatCurrencyBrl(periodTotal)}`,
    `- Média mensal (meses com gastos): ${formatCurrencyBrl(monthlyAvg)}`,
    '',
    '## Evolução mensal de gastos',
  ];

  for (const point of expenseSeries) {
    lines.push(
      `- ${point.label}: ${formatCurrencyBrl(point.total)} (${point.count} ${point.count === 1 ? 'item' : 'itens'})`,
    );
  }

  if (categoryAverages.length > 0) {
    lines.push('', '## Médias por categoria');
    for (const row of categoryAverages) {
      lines.push(
        `- ${row.category}: total ${formatCurrencyBrl(row.total)} | média ${formatCurrencyBrl(row.averagePerMonth)}/mês | ${row.percent}%`,
      );
    }
  }

  if (currentMonthExpenses.length > 0) {
    lines.push('', `## Lançamentos de ${formatMonthKeyPtBr(currentMonth)}`);
    for (const exp of currentMonthExpenses) {
      const note = exp.note ? ` (${exp.note})` : '';
      lines.push(
        `- ${formatCurrencyBrl(exp.amount)} - ${exp.category}${note}`,
      );
    }
  }

  if (activeRecurring.length > 0) {
    lines.push(
      '',
      '## Assinaturas e recorrentes ativas',
      `- Custo mensal equivalente: ${formatCurrencyBrl(recurringMonthlyEq)}`,
      `- Previsão de cobrança neste mês: ${formatCurrencyBrl(recurringDueNow)}`,
    );
    for (const rec of activeRecurring) {
      lines.push(
        `- ${rec.name}: ${formatCurrencyBrl(rec.amount)} (${rec.frequency})`,
      );
    }
  }

  if (includeInvestments && netWorthSeries.length > 0) {
    const latest = netWorthSeries[netWorthSeries.length - 1];
    lines.push('', '## Evolução patrimonial');
    for (const pt of netWorthSeries) {
      const usdPart =
        pt.totalUsd > 0
          ? ` + ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(pt.totalUsd)}`
          : '';
      lines.push(`- ${pt.label}: ${formatCurrencyBrl(pt.total)}${usdPart}`);
    }
    if (latest.groups.length > 0) {
      lines.push('', `### Composição em ${latest.label}`);
      for (const g of latest.groups) {
        const usdPart =
          g.totalUsd > 0
            ? ` + ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(g.totalUsd)}`
            : '';
        lines.push(
          `- ${g.group}: ${formatCurrencyBrl(g.total)}${usdPart}${g.total > 0 ? ` (${g.percent}%)` : ''}`,
        );
      }
    }
  }

  return lines.join('\n').trim();
}
