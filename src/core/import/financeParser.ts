import type {
  InvestmentCurrency,
  RecurringFrequency,
  SettlementDirection,
} from '@/core/types/entities';
import {
  getCurrentMonthKey,
  normalizeCategoryName,
  parseCurrencyInput,
} from '@/modules/finance/utils';

export type FinanceImportSection =
  | 'expenses'
  | 'recurring'
  | 'settlements'
  | 'bills'
  | 'investments';

export interface ParsedSettlementPersonBlock {
  tempId: string;
  name: string;
  allowanceAmount: number | null;
  allowanceLabel?: string;
  allowanceNeedsValue: boolean;
  items: Array<{
    tempId: string;
    direction: SettlementDirection;
    amount: number;
    description: string;
    occurredOn?: string;
    installmentsRemaining: number | null;
    isDuplicate: boolean;
    selected: boolean;
  }>;
}

export interface ParsedExpenseRow {
  tempId: string;
  month: string;
  amount: number;
  category: string;
  note?: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface ParsedBillRow {
  tempId: string;
  name: string;
  dueDay: number | null;
  isDuplicate: boolean;
  selected: boolean;
}

export interface ParsedRecurringRow {
  tempId: string;
  name: string;
  amount: number;
  frequency: RecurringFrequency;
  billingDay: number | null;
  billingMonth: number | null;
  isFixedMonthly: boolean;
  isDuplicate: boolean;
  selected: boolean;
}

export interface ParsedInvestmentRow {
  tempId: string;
  month: string;
  group: string;
  asset: string;
  amount: number;
  currency: InvestmentCurrency;
  needsAmount: boolean;
  recordedOn?: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface FinanceParseResult {
  settlements: ParsedSettlementPersonBlock[];
  expenses: ParsedExpenseRow[];
  bills: ParsedBillRow[];
  recurring: ParsedRecurringRow[];
  investments: ParsedInvestmentRow[];
  warnings: string[];
}

export interface FinanceDedupeContext {
  expenseKeys?: Set<string>;
  billNames?: Set<string>;
  recurringNames?: Set<string>;
  settlementItemKeys?: Set<string>;
  investmentKeys?: Set<string>;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  janeiro: 1,
  fev: 2,
  fevereiro: 2,
  mar: 3,
  marco: 3,
  abr: 4,
  abril: 4,
  mai: 5,
  maio: 5,
  jun: 6,
  junho: 6,
  jul: 7,
  julho: 7,
  ago: 8,
  agosto: 8,
  set: 9,
  setembro: 9,
  out: 10,
  outubro: 10,
  nov: 11,
  novembro: 11,
  dez: 12,
  dezembro: 12,
};

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseShortDate(dayStr: string, monthStr: string, refYear: number): string | undefined {
  const day = Number(dayStr);
  const month = Number(monthStr);
  if (day < 1 || day > 31 || month < 1 || month > 12) return undefined;
  return `${refYear}-${pad2(month)}-${pad2(day)}`;
}

export function expenseDedupeKey(
  month: string,
  amount: number,
  category: string,
  note?: string,
): string {
  return `${month}|${amount.toFixed(2)}|${stripAccents(category.trim())}|${stripAccents((note ?? '').trim())}`;
}

export function settlementItemDedupeKey(
  personName: string,
  month: string,
  direction: SettlementDirection,
  amount: number,
  description: string,
): string {
  return `${stripAccents(personName.trim())}|${month}|${direction}|${amount.toFixed(2)}|${stripAccents(description.trim())}`;
}

export function investmentDedupeKey(
  month: string,
  group: string,
  asset: string,
): string {
  return `${month}|${stripAccents(group.trim())}|${stripAccents(asset.trim())}`;
}

type Section =
  | 'none'
  | 'settlements'
  | 'expenses'
  | 'bills'
  | 'recurring'
  | 'investments';

/**
 * Tolerant parser for financial text notes (financeiro.txt format).
 * Supports multi-section files or pasted individual sections:
 * Acertos (with +/-, dates, xN installments), Gastos (with or without hyphen),
 * Contas Pessoais, Recorrentes (mensal/trimestral/anual), and Investimentos (grouped).
 */
export function parseFinanceText(
  rawText: string,
  options: {
    targetMonth?: string;
    dedupe?: FinanceDedupeContext;
    defaultSection?: FinanceImportSection;
    defaultSettlementPersonName?: string;
  } = {},
): FinanceParseResult {
  const targetMonth = options.targetMonth ?? getCurrentMonthKey();
  const refYear = Number(targetMonth.split('-')[0]) || new Date().getFullYear();
  const dedupe = options.dedupe ?? {};

  const settlements: ParsedSettlementPersonBlock[] = [];
  const expenses: ParsedExpenseRow[] = [];
  const bills: ParsedBillRow[] = [];
  const recurring: ParsedRecurringRow[] = [];
  const investments: ParsedInvestmentRow[] = [];
  const warnings: string[] = [];

  let section: Section = options.defaultSection ?? 'none';
  let currentPerson: ParsedSettlementPersonBlock | null = null;
  let currentInvestmentMonth = targetMonth;
  let currentInvestmentGroup = 'Investido';

  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  let seq = 0;

  const ensureDefaultPerson = () => {
    if (!currentPerson) {
      currentPerson = {
        tempId: `sp-${seq++}`,
        name: options.defaultSettlementPersonName?.trim() || 'Pessoa',
        allowanceAmount: null,
        allowanceNeedsValue: false,
        items: [],
      };
      settlements.push(currentPerson);
    }
    return currentPerson;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-_=]{3,}$/.test(line)) continue;
    const norm = stripAccents(line).replace(/:$/, '').trim();

    // Detect section headers
    const acertoHeader = line.match(/^acertos?\s+(.+?):?$/i);
    if (acertoHeader) {
      section = 'settlements';
      currentPerson = {
        tempId: `sp-${seq++}`,
        name: acertoHeader[1].trim(),
        allowanceAmount: null,
        allowanceNeedsValue: false,
        items: [],
      };
      settlements.push(currentPerson);
      continue;
    }

    if (/^(anotacoes\s+gastos|gastos(?:\s+do\s+mes)?|despesas)$/.test(norm)) {
      section = 'expenses';
      continue;
    }

    if (/^(contas\s+pessoais|contas\s+fixas|contas)$/.test(norm)) {
      section = 'bills';
      continue;
    }

    if (/^(recorrentes?|assinaturas)$/.test(norm)) {
      section = 'recurring';
      continue;
    }

    if (/^(investimentos?|patrimonio)$/.test(norm)) {
      section = 'investments';
      currentInvestmentMonth = targetMonth;
      currentInvestmentGroup = 'Investido';
      continue;
    }

    // Parse lines inside active section
    if (section === 'settlements') {
      if (/^total\s*:/i.test(line)) continue;
      if (!currentPerson && options.defaultSection === 'settlements') {
        if (/^[+-]/.test(line)) {
          ensureDefaultPerson();
        } else {
          currentPerson = {
            tempId: `sp-${seq++}`,
            name: line.replace(/:$/, '').trim(),
            allowanceAmount: null,
            allowanceNeedsValue: false,
            items: [],
          };
          settlements.push(currentPerson);
          continue;
        }
      }
      if (!currentPerson) continue;

      // Placeholder allowance: "+ x auxilio"
      const placeholderAllowance = line.match(/^([+-])\s*x\s+(.+)$/i);
      if (placeholderAllowance) {
        currentPerson.allowanceAmount = null;
        currentPerson.allowanceLabel = placeholderAllowance[2].trim();
        currentPerson.allowanceNeedsValue = true;
        warnings.push(
          `Acertos (${currentPerson.name}): valor de "${currentPerson.allowanceLabel}" está marcado como "x" — preencha na prévia se desejar.`,
        );
        continue;
      }

      // Standard signed item: "-50,00 Item exemplo (15-10) x3" or "+500 auxilio"
      const signedMatch = line.match(
        /^([+-])\s*R?\$?\s*(\d+(?:[.,]\d{1,2})?)\s+(.+)$/i,
      );
      if (signedMatch) {
        const direction: SettlementDirection =
          signedMatch[1] === '+' ? 'credit' : 'debit';
        const amount = parseCurrencyInput(signedMatch[2]);
        if (typeof amount !== 'number') continue;

        let rest = signedMatch[3].trim();

        // Check if it's an allowance line
        if (/^aux[ií]lio$/i.test(stripAccents(rest))) {
          currentPerson.allowanceAmount = direction === 'credit' ? amount : -amount;
          currentPerson.allowanceLabel = rest;
          currentPerson.allowanceNeedsValue = false;
          continue;
        }

        // Extract optional trailing xN installment (with or without leading space)
        let installmentsRemaining: number | null = null;
        const instMatch = rest.match(/\s*x(\d+)\s*$/i);
        if (instMatch) {
          installmentsRemaining = Number(instMatch[1]);
          rest = rest.slice(0, instMatch.index).trim();
        }

        // Extract optional date (dd-mm) or (dd/mm)
        let occurredOn: string | undefined;
        const dateMatch = rest.match(/\((\d{1,2})[-/](\d{1,2})\)\s*$/);
        if (dateMatch) {
          occurredOn = parseShortDate(dateMatch[1], dateMatch[2], refYear);
          rest = rest.slice(0, dateMatch.index).trim();
        }

        const key = settlementItemDedupeKey(
          currentPerson.name,
          targetMonth,
          direction,
          amount,
          rest,
        );
        const isDuplicate = Boolean(dedupe.settlementItemKeys?.has(key));

        currentPerson.items.push({
          tempId: `si-${seq++}`,
          direction,
          amount,
          description: rest,
          occurredOn,
          installmentsRemaining,
          isDuplicate,
          selected: !isDuplicate,
        });
      }
      continue;
    }

    if (section === 'expenses') {
      // Matches both "33,31 - saúde (obs)" and "9,28 locomoção"
      const expMatch = line.match(
        /^R?\$?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:[-–—]\s*|\s+)(.+)$/i,
      );
      if (!expMatch) {
        warnings.push(`Gasto ignorado (formato não reconhecido): "${line}"`);
        continue;
      }
      const amount = parseCurrencyInput(expMatch[1]);
      if (typeof amount !== 'number' || amount <= 0) continue;

      let categoryRaw = expMatch[2].trim();
      let note: string | undefined;
      const noteMatch = categoryRaw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      if (noteMatch && noteMatch[1].trim()) {
        categoryRaw = noteMatch[1].trim();
        note = noteMatch[2].trim();
      }

      const category = normalizeCategoryName(categoryRaw) || 'Outros';
      const key = expenseDedupeKey(targetMonth, amount, category, note);
      const isDuplicate = Boolean(dedupe.expenseKeys?.has(key));

      expenses.push({
        tempId: `exp-${seq++}`,
        month: targetMonth,
        amount,
        category,
        note,
        isDuplicate,
        selected: !isDuplicate,
      });
      continue;
    }

    if (section === 'bills') {
      const billMatch = line.match(/^(.+?)(?:\s*\((\d{1,2})\))?$/);
      if (!billMatch) continue;
      const name = billMatch[1].trim();
      if (!name) continue;
      const dueDay = billMatch[2] ? Number(billMatch[2]) : null;
      const isDuplicate = Boolean(dedupe.billNames?.has(stripAccents(name)));

      bills.push({
        tempId: `bill-${seq++}`,
        name,
        dueDay: dueDay && dueDay >= 1 && dueDay <= 31 ? dueDay : null,
        isDuplicate,
        selected: !isDuplicate,
      });
      continue;
    }

    if (section === 'recurring') {
      const lower = stripAccents(line);
      let frequency: RecurringFrequency = 'monthly';
      if (lower.includes('trimestral')) frequency = 'quarterly';
      else if (lower.includes('anual')) frequency = 'annual';
      else if (lower.includes('mensal')) frequency = 'monthly';

      let billingDay: number | null = null;
      let billingMonth: number | null = null;

      // Look for dd/mm date
      const dmMatch = line.match(/(\d{1,2})\/(\d{1,2})/);
      if (dmMatch) {
        billingDay = Number(dmMatch[1]);
        billingMonth = Number(dmMatch[2]);
      } else {
        const dayMatch = lower.match(/dia\s+(\d{1,2})/);
        if (dayMatch) billingDay = Number(dayMatch[1]);
        for (const [mName, mNum] of Object.entries(MONTH_NAME_MAP)) {
          if (new RegExp(`\\b${mName}\\b`).test(lower)) {
            billingMonth = mNum;
            break;
          }
        }
      }

      // Strip parenthetical metadata to extract name and amount cleanly
      const withoutParens = line.replace(/\([^)]*\)/g, ' ').trim();
      const amountMatch = withoutParens.match(
        /(\d+(?:[.,]\d{1,2})?)\s*(?:mensal|trimestral|anual)?\s*$/i,
      );
      if (!amountMatch) {
        warnings.push(`Recorrente ignorado (valor não encontrado): "${line}"`);
        continue;
      }

      const amount = parseCurrencyInput(amountMatch[1]);
      if (typeof amount !== 'number' || amount <= 0) continue;

      const name = withoutParens
        .slice(0, amountMatch.index)
        .replace(/[-–—:]\s*$/, '')
        .trim();
      if (!name) continue;

      const isDuplicate = Boolean(dedupe.recurringNames?.has(stripAccents(name)));
      recurring.push({
        tempId: `rec-${seq++}`,
        name,
        amount,
        frequency,
        billingDay:
          billingDay && billingDay >= 1 && billingDay <= 31 ? billingDay : null,
        billingMonth:
          frequency === 'monthly'
            ? null
            : billingMonth && billingMonth >= 1 && billingMonth <= 12
              ? billingMonth
              : null,
        isFixedMonthly: false,
        isDuplicate,
        selected: !isDuplicate,
      });
      continue;
    }

    if (section === 'investments') {
      // Optional month label like "Dez" or "2026-12"
      if (/^\d{4}-\d{2}$/.test(norm)) {
        currentInvestmentMonth = norm;
        continue;
      }
      if (MONTH_NAME_MAP[norm]) {
        currentInvestmentMonth = `${refYear}-${pad2(MONTH_NAME_MAP[norm])}`;
        continue;
      }

      // Detect optional currency prefix or trailing tag (US$, USD, $)
      let currency: InvestmentCurrency = 'BRL';
      let invLine = line;
      if (/^(?:US\$|\$|USD\s+)/i.test(invLine)) {
        currency = 'USD';
        invLine = invLine.replace(/^(?:US\$|\$|USD)\s*/i, '');
      } else if (/^R\$\s*/i.test(invLine)) {
        invLine = invLine.replace(/^R\$\s*/i, '');
      }

      // Group header (no leading number or X placeholder)
      const assetLineMatch = invLine.match(
        /^(x|\d+(?:\.\d{3})*(?:[.,]\d{1,2})?)\s+(.+)$/i,
      );
      if (!assetLineMatch) {
        currentInvestmentGroup = normalizeCategoryName(line);
        continue;
      }

      const rawVal = assetLineMatch[1];
      const needsAmount = rawVal.toLowerCase() === 'x';
      const parsedVal = needsAmount ? 0 : parseCurrencyInput(rawVal);
      if (typeof parsedVal !== 'number') continue;

      let assetRaw = assetLineMatch[2].trim();
      if (/\b(?:USD|US\$)\b/i.test(assetRaw)) {
        currency = 'USD';
        assetRaw = assetRaw
          .replace(/\(\s*(?:USD|US\$)\s*\)/gi, '')
          .replace(/\b(?:USD|US\$)\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim();
      }

      let recordedOn: string | undefined;
      const dateMatch = assetRaw.match(/\((\d{1,2})[-/](\d{1,2})\)\s*$/);
      if (dateMatch) {
        recordedOn = parseShortDate(dateMatch[1], dateMatch[2], refYear);
        assetRaw = assetRaw.slice(0, dateMatch.index).trim();
      }

      if (needsAmount) {
        warnings.push(
          `Investimento "${assetRaw}" veio com "X" — informe o valor na prévia antes de importar.`,
        );
      }

      const key = investmentDedupeKey(
        currentInvestmentMonth,
        currentInvestmentGroup,
        assetRaw,
      );
      const isDuplicate = Boolean(dedupe.investmentKeys?.has(key));

      investments.push({
        tempId: `inv-${seq++}`,
        month: currentInvestmentMonth,
        group: currentInvestmentGroup,
        asset: assetRaw,
        amount: parsedVal,
        currency,
        needsAmount,
        recordedOn,
        isDuplicate,
        selected: !isDuplicate && !needsAmount,
      });
    }
  }

  return {
    settlements,
    expenses,
    bills,
    recurring,
    investments,
    warnings,
  };
}
