import type {
  FinanceBill,
  FinanceBillCheck,
  FinanceExpense,
  FinanceRecurringItem,
  RecurringFrequency,
} from '@/core/types/entities';

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Alimentação',
  'Mercado',
  'Transporte',
  'Saúde',
  'Lazer',
  'Moradia',
  'Educação',
  'Assinaturas',
  'Doação',
  'Empréstimo',
  'Outros',
] as const;

export const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  monthly: 'Mensal',
  quarterly: 'Trimestral',
  annual: 'Anual',
};

export const MONTH_NAMES_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const MONTH_NAMES_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function sanitizeCycleStartDay(day?: number | null): number {
  if (typeof day !== 'number' || !Number.isFinite(day)) return 1;
  return Math.max(1, Math.min(28, Math.round(day)));
}

export function getCurrentMonthKey(
  now: Date = new Date(),
  cycleStartDay: number = 1,
): string {
  const safeDay = sanitizeCycleStartDay(cycleStartDay);
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  if (now.getDate() < safeDay) {
    m -= 1;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthKeyPtBr(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const label = MONTH_NAMES_LONG[(m || 1) - 1] ?? '';
  return `${label} de ${y}`;
}

/**
 * Parses a yearless DD/MM (or DD-MM, or bare DD) input using the year from monthKey.
 * Returns null if empty, or 'invalid' if malformed.
 */
export function parseShortDayMonth(
  raw: string,
  monthKey: string,
): string | null | 'invalid' {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const [refYearStr, refMonthStr] = monthKey.split('-');
  const refYear = Number(refYearStr) || new Date().getFullYear();
  const refMonth = Number(refMonthStr) || 1;

  const dmMatch = trimmed.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})$/);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const month = Number(dmMatch[2]);
    if (day < 1 || day > 31 || month < 1 || month > 12) return 'invalid';
    return `${refYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const dayOnly = trimmed.match(/^(\d{1,2})$/);
  if (dayOnly) {
    const day = Number(dayOnly[1]);
    if (day < 1 || day > 31) return 'invalid';
    return `${refYear}-${String(refMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return 'invalid';
}

export function formatIsoToDayMonth(isoDate?: string | null): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function parseCurrencyInput(raw: string): number | null | 'invalid' {
  let cleaned = raw
    .trim()
    .replace(/^(?:R\$|US\$|\$)\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return null;

  // Handle Brazilian formatting: 1.234,56 -> 1234.56
  if (cleaned.includes(',') && cleaned.includes('.')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100_000_000) {
    return 'invalid';
  }
  return Math.round(parsed * 100) / 100;
}

/**
 * Parses an amount string that may begin with '+' (credit) or '-' (debit).
 * Strips the sign so the saved numeric amount is always non-negative.
 */
export function parseSignedAmountInput(raw: string): {
  sign: 'credit' | 'debit' | null;
  amount: number | null | 'invalid';
} {
  const trimmed = raw.trim();
  if (!trimmed) return { sign: null, amount: null };

  let sign: 'credit' | 'debit' | null = null;
  let body = trimmed;
  if (trimmed.startsWith('-')) {
    sign = 'debit';
    body = trimmed.slice(1).trim();
  } else if (trimmed.startsWith('+')) {
    sign = 'credit';
    body = trimmed.slice(1).trim();
  }

  return {
    sign,
    amount: parseCurrencyInput(body),
  };
}

export function formatCurrencyBrl(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatCurrencyByCode(
  value?: number | null,
  currency: 'BRL' | 'USD' = 'BRL',
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (currency === 'USD') {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  }
  return formatCurrencyBrl(value);
}

export function normalizeCategoryName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function summarizeExpensesByCategory(
  expenses: FinanceExpense[],
): Array<{ category: string; total: number; count: number; percent: number }> {
  const totals = new Map<string, { category: string; total: number; count: number }>();
  let grandTotal = 0;

  for (const exp of expenses) {
    const key = exp.category.trim().toLowerCase();
    grandTotal += exp.amount;
    const existing = totals.get(key);
    if (existing) {
      existing.total = Math.round((existing.total + exp.amount) * 100) / 100;
      existing.count += 1;
    } else {
      totals.set(key, {
        category: exp.category.trim() || 'Outros',
        total: Math.round(exp.amount * 100) / 100,
        count: 1,
      });
    }
  }

  return [...totals.values()]
    .map((item) => ({
      ...item,
      percent: grandTotal > 0 ? Math.round((item.total / grandTotal) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, 'pt-BR'));
}

export function calculateMonthlyEquivalent(
  item: Pick<FinanceRecurringItem, 'amount' | 'frequency'>,
): number {
  const divisor =
    item.frequency === 'annual' ? 12 : item.frequency === 'quarterly' ? 3 : 1;
  return Math.round((item.amount / divisor) * 100) / 100;
}

/**
 * Checks whether a recurring subscription/charge is due in the given YYYY-MM month.
 * - monthly: always due
 * - quarterly: due when (month - billingMonth) % 3 === 0
 * - annual: due when month === billingMonth
 */
export function isRecurringDueInMonth(
  item: Pick<FinanceRecurringItem, 'frequency' | 'billingMonth' | 'active'>,
  monthKey: string,
): boolean {
  if (!item.active) return false;
  if (item.frequency === 'monthly') return true;

  const [, monthStr] = monthKey.split('-');
  const targetMonth = Number(monthStr);
  const refMonth = item.billingMonth;
  if (!refMonth || refMonth < 1 || refMonth > 12 || !targetMonth) {
    return false;
  }

  if (item.frequency === 'annual') {
    return targetMonth === refMonth;
  }

  // quarterly
  return (((targetMonth - refMonth) % 3) + 3) % 3 === 0;
}

export function getDueMonthsForRecurring(
  item: Pick<FinanceRecurringItem, 'frequency' | 'billingMonth'>,
): string {
  if (item.frequency === 'monthly') return 'Todos os meses';
  const ref = item.billingMonth;
  if (!ref || ref < 1 || ref > 12) return 'Mês não definido';

  if (item.frequency === 'annual') {
    return MONTH_NAMES_LONG[ref - 1];
  }

  // quarterly: list all 4 months in ascending order
  const months: number[] = [];
  for (let m = 1; m <= 12; m++) {
    if ((((m - ref) % 3) + 3) % 3 === 0) months.push(m);
  }
  return months.map((m) => MONTH_NAMES_SHORT[m - 1]).join(', ');
}

export interface BillWithMonthlyStatus {
  bill: FinanceBill;
  check: FinanceBillCheck | null;
  paid: boolean;
}

/**
 * Combines fixed bills with checks scoped strictly to the requested YYYY-MM month.
 * Moving to a new month automatically resets every bill to unpaid without erasing history.
 */
export function mergeBillsWithMonthChecks(
  bills: FinanceBill[],
  checks: FinanceBillCheck[],
  monthKey: string,
): BillWithMonthlyStatus[] {
  const checkByBillId = new Map<string, FinanceBillCheck>();
  for (const check of checks) {
    if (check.month === monthKey && !check.deletedAt) {
      checkByBillId.set(check.billId, check);
    }
  }

  return bills
    .filter((b) => b.active && !b.deletedAt)
    .sort((a, b) => {
      const da = a.dueDay ?? 99;
      const db = b.dueDay ?? 99;
      return da - db || a.name.localeCompare(b.name, 'pt-BR');
    })
    .map((bill) => {
      const check = checkByBillId.get(bill.id) ?? null;
      return {
        bill,
        check,
        paid: Boolean(check?.paid),
      };
    });
}
