import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Lock,
  Receipt,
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
import { subscribeStorageChanges } from '@/core/storage/events';
import { Button, Card, PageHeader, cn } from '@/components/ui/primitives';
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

export function FinanceModulePage() {
  const currentMonth = getCurrentMonthKey();
  const [monthKey, setMonthKey] = useState(currentMonth);
  const [activeTab, setActiveTab] = useState<FinanceTab>('expenses');
  const [loading, setLoading] = useState(true);

  const [allExpenses, setAllExpenses] = useState<FinanceExpense[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [bills, setBills] = useState<FinanceBill[]>([]);
  const [billChecks, setBillChecks] = useState<FinanceBillCheck[]>([]);
  const [recurringItems, setRecurringItems] = useState<FinanceRecurringItem[]>(
    [],
  );

  // Settlements & Investments state
  const [people, setPeople] = useState<FinanceSettlementPerson[]>([]);
  const [settlementItems, setSettlementItems] = useState<
    FinanceSettlementItem[]
  >([]);
  const [settledByPersonId, setSettledByPersonId] = useState<
    Record<string, boolean>
  >({});
  const [allSnapshots, setAllSnapshots] = useState<FinanceInvestmentSnapshot[]>(
    [],
  );

  const loadData = useCallback(async (targetMonth: string) => {
    let [expAll, cats, billList, checks, rec, ppl, sItems, snapshots] =
      await Promise.all([
        financeRepository.listAllExpenses(),
        financeRepository.listCategories(),
        financeRepository.listBills(),
        financeRepository.listBillChecksByMonth(targetMonth),
        financeRepository.listRecurring(),
        settlementsRepository.listPeople(),
        settlementsRepository.listItemsForMonthWithRollover(targetMonth),
        investmentsRepository.listSnapshotsDesc(),
      ]);

    // Auto pre-fill new month's investments with previous month's assets (blank values & dates)
    const hasCurrentSnapshot = snapshots.some((s) => s.month === targetMonth);
    const hasPreviousSnapshot = snapshots.some(
      (s) => s.month < targetMonth && s.entries.length > 0,
    );
    if (!hasCurrentSnapshot && hasPreviousSnapshot) {
      await investmentsRepository.copyFromLatestPreviousMonth(targetMonth);
      snapshots = await investmentsRepository.listSnapshotsDesc();
    }

    const settledMap: Record<string, boolean> = {};
    for (const check of checks) {
      if (check.billId.startsWith('settlement:') && check.paid) {
        const pid = check.billId.slice('settlement:'.length);
        settledMap[pid] = true;
      }
    }

    setAllExpenses(expAll);
    setCategories(cats);
    setBills(billList);
    setBillChecks(checks);
    setRecurringItems(rec);
    setPeople(ppl);
    setSettlementItems(sItems);
    setSettledByPersonId(settledMap);
    setAllSnapshots(snapshots);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData(monthKey);
    return subscribeStorageChanges((ev) => {
      if (ev.source === 'remote' && ev.storeName.startsWith('finance_')) {
        void loadData(monthKey);
      }
    });
  }, [loadData, monthKey]);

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

  const handleSaveExpense = async (
    input: SaveExpenseInput,
    editingId?: string,
  ) => {
    await financeRepository.saveExpense(input, editingId);
    await loadData(monthKey);
  };

  const handleDeleteExpense = async (id: string) => {
    await financeRepository.removeExpense(id);
    await loadData(monthKey);
  };

  const handleSaveBill = async (input: SaveBillInput, editingId?: string) => {
    await financeRepository.saveBill(input, editingId);
    await loadData(monthKey);
  };

  const handleDeleteBill = async (id: string) => {
    await financeRepository.removeBill(id);
    await loadData(monthKey);
  };

  const handleToggleBillPaid = async (billId: string) => {
    await financeRepository.toggleBillPaid(billId, monthKey);
    await loadData(monthKey);
  };

  const handleSaveRecurring = async (
    input: SaveRecurringInput,
    editingId?: string,
  ) => {
    await financeRepository.saveRecurring(input, editingId);
    await loadData(monthKey);
  };

  const handleToggleRecurring = async (id: string) => {
    await financeRepository.toggleRecurringActive(id);
    await loadData(monthKey);
  };

  const handleDeleteRecurring = async (id: string) => {
    await financeRepository.removeRecurring(id);
    await loadData(monthKey);
  };

  const handleSavePerson = async (
    input: SavePersonInput,
    editingId?: string,
  ) => {
    await settlementsRepository.savePerson(input, editingId);
    await loadData(monthKey);
  };

  const handleDeletePerson = async (id: string) => {
    await settlementsRepository.removePerson(id);
    await loadData(monthKey);
  };

  const handleSaveSettlementItem = async (
    input: SaveSettlementItemInput,
    editingId?: string,
  ) => {
    await settlementsRepository.saveItem(input, editingId);
    await loadData(monthKey);
  };

  const handleDeleteSettlementItem = async (id: string) => {
    await settlementsRepository.removeItem(id);
    await loadData(monthKey);
  };

  const handleTogglePersonSettled = async (personId: string) => {
    await settlementsRepository.togglePersonMonthSettled(personId, monthKey);
    await loadData(monthKey);
  };

  const handleSaveInvestmentEntry = async (input: SaveInvestmentEntryInput) => {
    await investmentsRepository.upsertEntry(monthKey, input);
    await loadData(monthKey);
  };

  const handleDeleteInvestmentEntry = async (entryId: string) => {
    await investmentsRepository.removeEntry(monthKey, entryId);
    await loadData(monthKey);
  };

  const handleCopyPreviousInvestments = async () => {
    await investmentsRepository.copyFromLatestPreviousMonth(monthKey);
    await loadData(monthKey);
  };

  const inRouter = useInRouterContext();
  const importSection = TAB_TO_IMPORT_SECTION[activeTab];

  return (
    <div className="space-y-5 min-w-0">
      <PageHeader
        title="Financeiro"
        description="Gastos e recorrentes, acertos familiares, contas mensais, patrimônio e estatísticas."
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
                onClick={() => setMonthKey((prev) => shiftMonthKey(prev, -1))}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span
                id="finance-current-month-label"
                className="px-2.5 text-sm font-semibold text-[var(--text-primary)] min-w-[132px] text-center"
              >
                {formatMonthKeyPtBr(monthKey)}
              </span>
              <button
                type="button"
                id="finance-next-month"
                aria-label="Próximo mês"
                onClick={() => setMonthKey((prev) => shiftMonthKey(prev, 1))}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              {monthKey !== currentMonth ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMonthKey(currentMonth)}
                >
                  Hoje
                </Button>
              ) : null}
            </div>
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
          onTogglePersonSettled={handleTogglePersonSettled}
        />
      ) : activeTab === 'bills' ? (
        <BillsTab
          monthKey={monthKey}
          bills={bills}
          checks={billChecks}
          recurringItems={recurringItems}
          settlementPeople={people}
          settlementItems={settlementItems}
          settledByPersonId={settledByPersonId}
          onTogglePaid={handleToggleBillPaid}
          onTogglePersonSettled={handleTogglePersonSettled}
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
          onSelectMonth={setMonthKey}
        />
      )}
    </div>
  );
}
