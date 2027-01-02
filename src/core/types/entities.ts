export type SyncStatus = 'local' | 'pending' | 'synced';

export interface SyncableRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  syncStatus: SyncStatus;
  ownerId?: string | null;
  schemaVersion: number;
}

/* ==================== Saúde (Etapa 2) ==================== */

export interface MealEntry {
  text: string;
  skipped: boolean;
}

export interface HealthMeals {
  morning: MealEntry;
  lunch: MealEntry;
  afternoon: MealEntry;
  night: MealEntry;
}

export interface HealthExercise {
  isRest: boolean;
  activities: string[];
  note?: string;
}

export interface HealthEntry extends SyncableRecord {
  /** ISO calendar date: YYYY-MM-DD */
  date: string;
  weightKg?: number | null;
  weightNote?: string;
  /** HH:mm format (e.g. "01:30") */
  sleepStart?: string;
  /** HH:mm format (e.g. "09:20") */
  sleepEnd?: string;
  /** Calculated duration in minutes, handling overnight spans */
  sleepMinutes?: number | null;
  sleepNote?: string;
  meals: HealthMeals;
  exercise: HealthExercise;
}

/* ==================== Compromissos (Etapa 3) ==================== */

export type ReminderRuleType =
  | 'at_time'
  | 'minutes_before'
  | 'hours_before'
  | 'days_before'
  | 'day_before_at';

export interface AppointmentReminder {
  id: string;
  type: ReminderRuleType;
  /** Value for minutes_before, hours_before, or days_before */
  offsetValue?: number;
  /** HH:mm for day_before_at (e.g. "20:00" on the previous day) */
  atTime?: string;
  enabled: boolean;
}

export interface Appointment extends SyncableRecord {
  title: string;
  /** ISO calendar date: YYYY-MM-DD */
  date: string;
  /** HH:mm format (e.g. "08:00") */
  time: string;
  /** Local-aware ISO date-time string for sorting & reminder computation */
  startAt: string;
  notes?: string;
  reminders: AppointmentReminder[];
  completed?: boolean;
}

/* ==================== Financeiro (Etapas 4, 5 e 6) ==================== */

export interface FinanceExpense extends SyncableRecord {
  /** YYYY-MM */
  month: string;
  /** Optional YYYY-MM-DD */
  date?: string;
  amount: number;
  category: string;
  note?: string;
  installmentsTotal?: number;
  installmentCurrent?: number;
}

export interface FinanceCategory extends SyncableRecord {
  name: string;
  isCustom: boolean;
  color?: string;
}

export interface FinanceBill extends SyncableRecord {
  name: string;
  dueDay?: number | null;
  defaultAmount?: number | null;
  linkedPersonId?: string | null;
  active: boolean;
  note?: string;
}

export interface FinanceBillCheck extends SyncableRecord {
  billId: string;
  /** YYYY-MM — scoping checks per month provides natural monthly reset */
  month: string;
  paid: boolean;
  paidAt?: string | null;
  amountPaid?: number | null;
}

export type RecurringFrequency = 'monthly' | 'quarterly' | 'annual';

export interface FinanceRecurringItem extends SyncableRecord {
  name: string;
  amount: number;
  frequency: RecurringFrequency;
  /** Day of month (1-31) */
  billingDay?: number | null;
  /** Month of year (1-12), used for annual/quarterly reference */
  billingMonth?: number | null;
  nextDueDate?: string | null;
  note?: string;
  active: boolean;
  /** When frequency === 'monthly' and true, hides the amber "Vence neste mês" badge */
  isFixedMonthly?: boolean;
}

export interface FinanceSettlementPerson extends SyncableRecord {
  name: string;
  /** Flexible settlement window start day (e.g. 8) */
  settlementDayMin: number;
  /** Flexible settlement window end day (e.g. 10) */
  settlementDayMax: number;
  hasAllowance?: boolean;
  allowanceAmount?: number | null;
  allowanceLabel?: string;
  linkedBillId?: string | null;
  active: boolean;
}

export type SettlementDirection = 'credit' | 'debit';

export interface FinanceSettlementItem extends SyncableRecord {
  personId: string;
  /** YYYY-MM */
  month: string;
  direction: SettlementDirection;
  amount: number;
  description: string;
  /** Optional YYYY-MM-DD */
  occurredOn?: string;
  /** Remaining installments including this month (e.g. 3 for x3) */
  installmentsRemaining?: number | null;
  installmentsTotal?: number | null;
  /** Shared ID across rolled-over monthly installments */
  seriesId?: string | null;
  settled: boolean;
}

export type InvestmentCurrency = 'BRL' | 'USD';

export interface InvestmentEntry {
  id: string;
  /** e.g. 'Reserva', 'Investido', 'Fluxo de caixa', 'Outros', or custom */
  group: string;
  asset: string;
  amount: number;
  currency?: InvestmentCurrency;
  /** True when auto-populated from the previous month awaiting value & check date */
  pendingValue?: boolean;
  /** Data de conferência (YYYY-MM-DD) */
  recordedOn?: string;
  note?: string;
}

export interface FinanceInvestmentSnapshot extends SyncableRecord {
  /** YYYY-MM */
  month: string;
  recordedAt: string;
  entries: InvestmentEntry[];
  note?: string;
}

/* ==================== Notas (Etapas 11 e 12) ==================== */

export type NoteFormat = 'text' | 'topics';

export interface NoteTopicItem {
  id: string;
  text: string;
  checked?: boolean;
}

export interface Note extends SyncableRecord {
  /** Optional title (trimmed, max 200 chars) */
  title: string;
  /** 'text' for freeform text (with inline list detection) or 'topics' for structured items */
  format: NoteFormat;
  /** Freeform body content (max 50_000 chars) */
  content: string;
  /** Structured topic list items (max 300 items) */
  topics: NoteTopicItem[];
  /** When true, note is isolated inside the PIN/pattern-protected Privadas subtab */
  isPrivate: boolean;
  /** When true, note appears pinned at the top of its subtab */
  pinned: boolean;
}

/* ==================== App Metadata & Preferences ==================== */

export type ThemeMode = 'system' | 'light' | 'dark';

export interface PrivateLockConfig {
  type: 'pin' | 'pattern';
  hash: string;
  salt: string;
  updatedAt: string;
}

/** Backwards-compatible alias for the shared PIN/pattern lock configuration */
export type InvestmentsLockConfig = PrivateLockConfig;

export interface AppPreferences {
  theme: ThemeMode;
  disabledModules: string[];
  /** Day of month (1-28) when the financial cycle rolls over (default: 1) */
  financeCycleStartDay?: number;
}

export type AppMetaKey =
  | 'preferences'
  | 'investments_lock'
  | 'sync_state'
  | 'schema_info';

export interface AppMetaEntry<T = unknown> {
  key: AppMetaKey | string;
  value: T;
  updatedAt: string;
}

export type DomainStoreName =
  | 'notes'
  | 'health_entries'
  | 'appointments'
  | 'finance_expenses'
  | 'finance_categories'
  | 'finance_bills'
  | 'finance_bill_checks'
  | 'finance_recurring'
  | 'finance_settlement_people'
  | 'finance_settlement_items'
  | 'finance_investments';

export type StoreName = DomainStoreName | 'app_meta';

export interface DomainEntityMap {
  notes: Note;
  health_entries: HealthEntry;
  appointments: Appointment;
  finance_expenses: FinanceExpense;
  finance_categories: FinanceCategory;
  finance_bills: FinanceBill;
  finance_bill_checks: FinanceBillCheck;
  finance_recurring: FinanceRecurringItem;
  finance_settlement_people: FinanceSettlementPerson;
  finance_settlement_items: FinanceSettlementItem;
  finance_investments: FinanceInvestmentSnapshot;
}
