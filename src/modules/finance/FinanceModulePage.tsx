import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Lock,
  Receipt,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import type {
  FinanceBill,
  FinanceBillCheck,
  FinanceExpense,
  FinanceInvestmentSnapshot,
  FinanceRecurringItem,
  FinanceSettlementItem,
  FinanceSettlementPerson,
} from '@/core/types/entities';
import { usePreferencesOptional } from '@/core/preferences/PreferencesContext';
import { subscribeStorageChanges } from '@/core/storage/events';
import { Badge, Button, Card, PageHeader, cn } from '@/components/ui/primitives';
import {
  financeRepository,
  type SaveBillInput,
  type SaveExpenseInput,
  type SaveRecurringInput,
} from './repository';
import {
  investmentsRepository,
  settlementsRepository,
  type SaveInvestmentEntryInput,
  type SavePersonInput,
  type SaveSettlementItemInput,
} from './settlementsRepository';
import {
  formatMonthKeyPtBr,
  getCurrentMonthKey,
  sanitizeCycleStartDay,
  shiftMonthKey,
} from './utils';
import { ExpensesTab } from './components/ExpensesTab';
import { BillsTab } from './components/BillsTab';
import { SettlementsTab } from './components/SettlementsTab';
import { InvestmentsTab } from './components/InvestmentsTab';
import { FinanceStatsTab } from './components/FinanceStatsTab';

type FinanceTab =
  | 'expenses'
  | 'settlements'
  | 'bills'
  | 'investments'
  | 'stats';

const TABS: Array<{ id: FinanceTab; label: string; icon: typeof Receipt }> = [
  { id: 'expenses', label: 'Gastos', icon: Receipt },
  { id: 'settlements', label: 'Acertos', icon: Users },
  { id: 'bills', label: 'Contas', icon: ListChecks },
  { id: 'investments', label: 'Investimentos', icon: Lock },
  { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
];

const TAB_TO_IMPORT_SECTION: Record<FinanceTab, string> = {
  expenses: 'expenses',
  settlements: 'settlements',
  bills: 'bills',
  investments: 'investments',
  stats: 'expenses',
};

function buildSettledMap(checks: FinanceBillCheck[]): Record<string, boolean> {
  const settledMap: Record<string, boolean> = {};
  for (const check of checks) {
    if (check.billId.startsWith('settlement:') && check.paid) {
      const pid = check.billId.slice('settlement:'.length);
      settledMap[pid] = true;
    }
  }
  return settledMap;
}

export function FinanceModulePage() {
  const prefsCtx = usePreferencesOptional();
  const cycleStartDay = sanitizeCycleStartDay(
    prefsCtx?.preferences.financeCycleStartDay,
  );
  const currentMonth = getCurrentMonthKey(new Date(), cycleStartDay);
  const [monthKey, setMonthKey] = useState(currentMonth);
  const userChangedMonthRef = useRef(false);
  const [activeTab, setActiveTab] = useState<FinanceTab>('expenses');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userChangedMonthRef.current) {
      setMonthKey(currentMonth);
    }
  }, [currentMonth]);

  const [allExpenses, setAllExpenses] = useState<FinanceExpense[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [bills, setBills] = useState<FinanceBill[]>([]);
  const [billChecks, setBillChecks] = useState<FinanceBillCheck[]>([]);
  const [auditedMonths, setAuditedMonths] = useState<Set<string>>(
    () => new Set(),
  );
  const [recurringItems, setRecurringItems] = useState<FinanceRecurringItem[]>(
    [],
  );

  // Settlements (current month for Acertos tab + previous month for Contas tab) & Investments state
  const [people, setPeople] = useState<FinanceSettlementPerson[]>([]);
  const [settlementItems, setSettlementItems] = useState<
    FinanceSettlementItem[]
  >([]);
  const [settledByPersonId, setSettledByPersonId] = useState<
    Record<string, boolean>
  >({});
  const [prevSettlementItems, setPrevSettlementItems] = useState<
    FinanceSettlementItem[]
  >([]);
  const [prevSettledByPersonId, setPrevSettledByPersonId] = useState<
    Record<string, boolean>
  >({});
  const [allSnapshots, setAllSnapshots] = useState<FinanceInvestmentSnapshot[]>(
    [],
  );

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);

  const loadData = useCallback(
    async (targetMonth: string, autoPrefillInvestments: boolean) => {
      const prevMonth = shiftMonthKey(targetMonth, -1);
      let [
        expAll,
        cats,
        billList,
        checks,
        prevChecks,
        auditedSet,
        rec,
        ppl,
        sItems,
        prevSItems,
        snapshots,
      ] = await Promise.all([
        financeRepository.listAllExpenses(),
        financeRepository.listCategories(),
        financeRepository.listBills(),
        financeRepository.listBillChecksByMonth(targetMonth),
        financeRepository.listBillChecksByMonth(prevMonth),
        financeRepository.listAuditedMonths(),
        financeRepository.listRecurring(),
        settlementsRepository.listPeople(),
        settlementsRepository.listItemsForMonthWithRollover(targetMonth),
        settlementsRepository.listItemsForMonthWithRollover(prevMonth),
        investmentsRepository.listSnapshotsDesc(),
      ]);

      // Auto pre-fill new month's investments only when the user actually opens the Investments tab
      if (autoPrefillInvestments) {
        const hasCurrentSnapshot = snapshots.some((s) => s.month === targetMonth);
        const hasPreviousSnapshot = snapshots.some(
          (s) => s.month < targetMonth && s.entries.length > 0,
        );
        if (!hasCurrentSnapshot && hasPreviousSnapshot) {
          await investmentsRepository.copyFromLatestPreviousMonth(targetMonth);
          snapshots = await investmentsRepository.listSnapshotsDesc();
        }
      }

      setAllExpenses(expAll);
      setCategories(cats);
      setBills(billList);
      setBillChecks(checks);
      setAuditedMonths(auditedSet);
      setRecurringItems(rec);
      setPeople(ppl);
      setSettlementItems(sItems);
      setSettledByPersonId(buildSettledMap(checks));
      setPrevSettlementItems(prevSItems);
      setPrevSettledByPersonId(buildSettledMap(prevChecks));
      setAllSnapshots(snapshots);
      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    const prefill = activeTab === 'investments';
    void loadData(monthKey, prefill);
    return subscribeStorageChanges((ev) => {
      if (ev.source === 'remote' && ev.storeName.startsWith('finance_')) {
        void loadData(monthKey, false);
      }
    });
  }, [loadData, monthKey, activeTab]);

  const expenses = useMemo(
    () =>
      allExpenses
        .filter((e) => e.month === monthKey)
        .sort((a, b) => {
          const da = a.date ?? a.createdAt;
          const db = b.date ?? b.createdAt;
          return db.localeCompare(da);
        }),
    [allExpenses, monthKey],
  );

  const currentSnapshot = useMemo(
    () => allSnapshots.find((s) => s.month === monthKey) ?? null,
    [allSnapshots, monthKey],
  );

  const previousSnapshot = useMemo(
    () =>
      allSnapshots.find((s) => s.month < monthKey && s.entries.length > 0) ??
      null,
    [allSnapshots, monthKey],
  );

  const isMonthAudited = auditedMonths.has(monthKey);

  const refresh = () => loadData(monthKey, activeTab === 'investments');

  const handleSaveExpense = async (
    input: SaveExpenseInput,
    editingId?: string,
  ) => {
    await financeRepository.saveExpense(input, editingId);
    await refresh();
  };

  const handleDeleteExpense = async (id: string) => {
    await financeRepository.removeExpense(id);
    await refresh();
  };

  const handleToggleMonthAudited = async () => {
    await financeRepository.toggleMonthAudited(monthKey);
    await refresh();
  };

  const handleSaveBill = async (input: SaveBillInput, editingId?: string) => {
    await financeRepository.saveBill(input, editingId);
    await refresh();
  };

  const handleDeleteBill = async (id: string) => {
    await financeRepository.removeBill(id);
    await refresh();
  };

  const handleToggleBillPaid = async (billId: string) => {
    await financeRepository.toggleBillPaid(billId, monthKey);
    await refresh();
  };

  const handleSaveRecurring = async (
    input: SaveRecurringInput,
    editingId?: string,
  ) => {
    await financeRepository.saveRecurring(input, editingId);
    await refresh();
  };

  const handleToggleRecurring = async (id: string) => {
    await financeRepository.toggleRecurringActive(id);
    await refresh();
  };

  const handleDeleteRecurring = async (id: string) => {
    await financeRepository.removeRecurring(id);
    await refresh();
  };

  const handleSavePerson = async (
    input: SavePersonInput,
    editingId?: string,
  ) => {
    await settlementsRepository.savePerson(input, editingId);
    await refresh();
  };

  const handleDeletePerson = async (id: string) => {
    await settlementsRepository.removePerson(id);
    await refresh();
  };

  const handleSaveSettlementItem = async (
    input: SaveSettlementItemInput,
    editingId?: string,
  ) => {
    await settlementsRepository.saveItem(input, editingId);
    await refresh();
  };

  const handleDeleteSettlementItem = async (id: string) => {
    await settlementsRepository.removeItem(id);
    await refresh();
  };

  const handleTogglePersonSettled = async (
    personId: string,
    targetMonth: string = monthKey,
  ) => {
    await settlementsRepository.togglePersonMonthSettled(personId, targetMonth);
    await refresh();
  };

  const handleSaveInvestmentEntry = async (input: SaveInvestmentEntryInput) => {
    await investmentsRepository.upsertEntry(monthKey, input);
    await refresh();
  };

  const handleDeleteInvestmentEntry = async (entryId: string) => {
    await investmentsRepository.removeEntry(monthKey, entryId);
    await refresh();
  };

  const handleCopyPreviousInvestments = async () => {
    await investmentsRepository.copyFromLatestPreviousMonth(monthKey);
    await refresh();
  };

  const selectMonth = (next: string) => {
    userChangedMonthRef.current = true;
    setMonthKey(next);
  };

  const inRouter = useInRouterContext();
  const importSection = TAB_TO_IMPORT_SECTION[activeTab];

  return (
    <div className="space-y-5 min-w-0">
      <PageHeader
        title="Financeiro"
        description={
          cycleStartDay > 1
            ? `Gastos e recorrentes, acertos familiares, contas mensais, patrimônio e estatísticas · Virada do mês no dia ${String(cycleStartDay).padStart(2, '0')}.`
            : 'Gastos e recorrentes, acertos familiares, contas mensais, patrimônio e estatísticas.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {inRouter ? (
              <Link
                to={`/dados?tab=finance&section=${importSection}`}
                id="finance-import-link"
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl text-sm font-medium border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Importar</span>
              </Link>
            ) : null}
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1">
              <button
                type="button"
                id="finance-prev-month"
                aria-label="Mês anterior"
                onClick={() => selectMonth(shiftMonthKey(monthKey, -1))}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span
                id="finance-current-month-label"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 text-sm font-semibold text-[var(--text-primary)] min-w-[132px] text-center"
              >
                <span>{formatMonthKeyPtBr(monthKey)}</span>
                {isMonthAudited ? (
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-label="Gastos auditados"
                  />
                ) : null}
              </span>
              <button
                type="button"
                id="finance-next-month"
                aria-label="Próximo mês"
                onClick={() => selectMonth(shiftMonthKey(monthKey, 1))}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              {monthKey !== currentMonth ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => selectMonth(currentMonth)}
                >
                  Hoje
                </Button>
              ) : null}
            </div>
            {cycleStartDay > 1 && inRouter ? (
              <Link
                to="/configuracoes"
                title="Alterar dia de virada do mês nas Configurações"
              >
                <Badge tone="teal">
                  Ciclo dia {String(cycleStartDay).padStart(2, '0')}
                </Badge>
              </Link>
            ) : null}
          </div>
        }
      />

      {/* All 5 Finance tabs always visible — balanced 2 rows on mobile, single row on desktop */}
      <div
        role="tablist"
        aria-label="Seções financeiras"
        className="flex flex-wrap gap-1.5 rounded-2xl p-1.5 bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`finance-tab-${tab.id}`}
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex-1 basis-[30%] sm:flex-initial sm:basis-auto inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium cursor-pointer whitespace-nowrap',
                selected
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card className="py-12 text-center text-sm text-[var(--text-muted)]">
          Carregando dados financeiros...
        </Card>
      ) : activeTab === 'expenses' ? (
        <ExpensesTab
          monthKey={monthKey}
          expenses={expenses}
          categories={categories}
          recurringItems={recurringItems}
          isMonthAudited={isMonthAudited}
          onToggleMonthAudited={handleToggleMonthAudited}
          onSave={handleSaveExpense}
          onDelete={handleDeleteExpense}
          onSaveRecurring={handleSaveRecurring}
          onToggleRecurring={handleToggleRecurring}
          onDeleteRecurring={handleDeleteRecurring}
        />
      ) : activeTab === 'settlements' ? (
        <SettlementsTab
          monthKey={monthKey}
          people={people}
          items={settlementItems}
          settledByPersonId={settledByPersonId}
          onSavePerson={handleSavePerson}
          onDeletePerson={handleDeletePerson}
          onSaveItem={handleSaveSettlementItem}
          onDeleteItem={handleDeleteSettlementItem}
          onTogglePersonSettled={(pid) => handleTogglePersonSettled(pid, monthKey)}
        />
      ) : activeTab === 'bills' ? (
        <BillsTab
          monthKey={monthKey}
          settlementsMonthKey={prevMonthKey}
          bills={bills}
          checks={billChecks}
          recurringItems={recurringItems}
          settlementPeople={people}
          settlementItems={prevSettlementItems}
          settledByPersonId={prevSettledByPersonId}
          onTogglePaid={handleToggleBillPaid}
          onTogglePersonSettled={(pid) =>
            handleTogglePersonSettled(pid, prevMonthKey)
          }
          onSaveBill={handleSaveBill}
          onDeleteBill={handleDeleteBill}
        />
      ) : activeTab === 'investments' ? (
        <InvestmentsTab
          monthKey={monthKey}
          snapshot={currentSnapshot}
          previousSnapshot={previousSnapshot}
          onSaveEntry={handleSaveInvestmentEntry}
          onDeleteEntry={handleDeleteInvestmentEntry}
          onCopyPreviousMonth={handleCopyPreviousInvestments}
        />
      ) : (
        <FinanceStatsTab
          monthKey={monthKey}
          allExpenses={allExpenses}
          recurringItems={recurringItems}
          allSnapshots={allSnapshots}
          onSelectMonth={selectMonth}
        />
      )}
    </div>
  );
}
