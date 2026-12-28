import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Receipt,
  Repeat,
} from 'lucide-react';
import type {
  FinanceBill,
  FinanceBillCheck,
  FinanceExpense,
  FinanceRecurringItem,
} from '@/core/types/entities';
import { Button, Card, PageHeader, cn } from '@/components/ui/primitives';
import {
  financeRepository,
  type SaveBillInput,
  type SaveExpenseInput,
  type SaveRecurringInput,
} from './repository';
import {
  formatMonthKeyPtBr,
  getCurrentMonthKey,
  shiftMonthKey,
} from './utils';
import { ExpensesTab } from './components/ExpensesTab';
import { BillsTab } from './components/BillsTab';
import { RecurringTab } from './components/RecurringTab';

type FinanceTab = 'expenses' | 'bills' | 'recurring';

const TABS: Array<{ id: FinanceTab; label: string; icon: typeof Receipt }> = [
  { id: 'expenses', label: 'Gastos', icon: Receipt },
  { id: 'bills', label: 'Contas', icon: ListChecks },
  { id: 'recurring', label: 'Recorrentes', icon: Repeat },
];

export function FinanceModulePage() {
  const currentMonth = getCurrentMonthKey();
  const [monthKey, setMonthKey] = useState(currentMonth);
  const [activeTab, setActiveTab] = useState<FinanceTab>('expenses');
  const [loading, setLoading] = useState(true);

  const [expenses, setExpenses] = useState<FinanceExpense[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [bills, setBills] = useState<FinanceBill[]>([]);
  const [billChecks, setBillChecks] = useState<FinanceBillCheck[]>([]);
  const [recurringItems, setRecurringItems] = useState<FinanceRecurringItem[]>(
    [],
  );

  const loadData = useCallback(async (targetMonth: string) => {
    const [exp, cats, billList, checks, rec] = await Promise.all([
      financeRepository.listExpensesByMonth(targetMonth),
      financeRepository.listCategories(),
      financeRepository.listBills(),
      financeRepository.listBillChecksByMonth(targetMonth),
      financeRepository.listRecurring(),
    ]);
    setExpenses(exp);
    setCategories(cats);
    setBills(billList);
    setBillChecks(checks);
    setRecurringItems(rec);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData(monthKey);
  }, [loadData, monthKey]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        description="Gastos por categoria, contas mensais com reset automático e assinaturas recorrentes."
        actions={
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
              className="px-2.5 text-sm font-semibold text-[var(--text-primary)] min-w-[140px] text-center"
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
        }
      />

      {/* Submodule Tabs */}
      <div
        role="tablist"
        aria-label="Seções financeiras"
        className="inline-flex flex-wrap rounded-xl p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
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
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
                selected
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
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
          onSave={handleSaveExpense}
          onDelete={handleDeleteExpense}
        />
      ) : activeTab === 'bills' ? (
        <BillsTab
          monthKey={monthKey}
          bills={bills}
          checks={billChecks}
          recurringItems={recurringItems}
          onTogglePaid={handleToggleBillPaid}
          onSaveBill={handleSaveBill}
          onDeleteBill={handleDeleteBill}
        />
      ) : (
        <RecurringTab
          monthKey={monthKey}
          items={recurringItems}
          onSave={handleSaveRecurring}
          onToggleActive={handleToggleRecurring}
          onDelete={handleDeleteRecurring}
        />
      )}
    </div>
  );
}
