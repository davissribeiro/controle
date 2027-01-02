import { useMemo, useState, type FormEvent } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  FinanceExpense,
  FinanceRecurringItem,
} from '@/core/types/entities';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  cn,
} from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import {
  formatCurrencyBrl,
  parseCurrencyInput,
  summarizeExpensesByCategory,
} from '../utils';
import type { SaveExpenseInput, SaveRecurringInput } from '../repository';
import { RecurringTab } from './RecurringTab';

const OTHER_CATEGORY_VALUE = '__other__';

interface ExpensesTabProps {
  monthKey: string;
  expenses: FinanceExpense[];
  categories: string[];
  recurringItems: FinanceRecurringItem[];
  isMonthAudited?: boolean;
  onToggleMonthAudited?: () => Promise<void>;
  onSave: (input: SaveExpenseInput, editingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveRecurring: (
    input: SaveRecurringInput,
    editingId?: string,
  ) => Promise<void>;
  onToggleRecurring: (id: string) => Promise<void>;
  onDeleteRecurring: (id: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function ExpensesTab({
  monthKey,
  expenses,
  categories,
  recurringItems,
  isMonthAudited = false,
  onToggleMonthAudited,
  onSave,
  onDelete,
  onSaveRecurring,
  onToggleRecurring,
  onDeleteRecurring,
}: ExpensesTabProps) {
  const inRouter = useInRouterContext();
  const [subTab, setSubTab] = useState<'month' | 'recurring'>('month');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceExpense | null>(null);
  const [amountRaw, setAmountRaw] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveCategory =
    selectedCategory === OTHER_CATEGORY_VALUE
      ? customCategory.trim()
      : selectedCategory.trim();

  const currentSnapshot = JSON.stringify({
    amountRaw,
    selectedCategory,
    customCategory,
    date,
    note,
  });

  const isDirty = formOpen && initialSnapshot !== '' && currentSnapshot !== initialSnapshot;

  const openNew = () => {
    const defaultCat = categories[0] ?? OTHER_CATEGORY_VALUE;
    setEditing(null);
    setAmountRaw('');
    setSelectedCategory(defaultCat);
    setCustomCategory('');
    setDate('');
    setNote('');
    setError(null);
    setInitialSnapshot(
      JSON.stringify({
        amountRaw: '',
        selectedCategory: defaultCat,
        customCategory: '',
        date: '',
        note: '',
      }),
    );
    setFormOpen(true);
  };

  const openEdit = (item: FinanceExpense) => {
    const isKnown = categories.some(
      (c) => c.toLowerCase() === item.category.toLowerCase(),
    );
    const nextSel = isKnown ? item.category : OTHER_CATEGORY_VALUE;
    const nextCustom = isKnown ? '' : item.category;
    const nextAmt = String(item.amount).replace('.', ',');
    const nextDate = item.date ?? '';
    const nextNote = item.note ?? '';
    setEditing(item);
    setAmountRaw(nextAmt);
    setSelectedCategory(nextSel);
    setCustomCategory(nextCustom);
    setDate(nextDate);
    setNote(nextNote);
    setError(null);
    setInitialSnapshot(
      JSON.stringify({
        amountRaw: nextAmt,
        selectedCategory: nextSel,
        customCategory: nextCustom,
        date: nextDate,
        note: nextNote,
      }),
    );
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const amount = parseCurrencyInput(amountRaw);
    if (amount === 'invalid' || amount == null || amount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    if (!effectiveCategory) {
      setError('Escolha ou escreva uma categoria para o gasto.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(
        {
          month: monthKey,
          amount,
          category: effectiveCategory,
          date: date || undefined,
          note: note.trim() || undefined,
        },
        editing?.id,
      );
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar gasto.');
    } finally {
      setSubmitting(false);
    }
  };

  const monthTotal = useMemo(
    () =>
      Math.round(expenses.reduce((sum, item) => sum + item.amount, 0) * 100) /
      100,
    [expenses],
  );

  const summary = useMemo(
    () => summarizeExpensesByCategory(expenses),
    [expenses],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return `${item.category} ${item.note ?? ''} ${item.amount}`
        .toLowerCase()
        .includes(q);
    });
  }, [expenses, categoryFilter, search]);

  return (
    <div className="space-y-4">
      {/* Sub-tabs: Mês (default) | Recorrentes */}
      <div
        role="tablist"
        aria-label="Subseções de gastos"
        className="inline-flex rounded-xl p-1 bg-[var(--surface-card)] border border-[var(--border-subtle)]"
      >
        <button
          type="button"
          role="tab"
          id="expenses-subtab-month"
          aria-selected={subTab === 'month'}
          onClick={() => setSubTab('month')}
          className={cn(
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer',
            subTab === 'month'
              ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Mês</span>
        </button>
        <button
          type="button"
          role="tab"
          id="expenses-subtab-recurring"
          aria-selected={subTab === 'recurring'}
          onClick={() => setSubTab('recurring')}
          className={cn(
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer',
            subTab === 'recurring'
              ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Recorrentes</span>
        </button>
      </div>

      {subTab === 'recurring' ? (
        <RecurringTab
          monthKey={monthKey}
          items={recurringItems}
          onSave={onSaveRecurring}
          onToggleActive={onToggleRecurring}
          onDelete={onDeleteRecurring}
        />
      ) : (
        <>
          {/* Header Summary */}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Card
              className={cn(
                'p-4 space-y-3',
                isMonthAudited &&
                  'border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/20',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Total de gastos no mês selecionado
                  </p>
                  <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                    {formatCurrencyBrl(monthTotal)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isMonthAudited ? (
                    <Badge tone="emerald" className="gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Auditado</span>
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Em andamento (manual)</Badge>
                  )}
                  <Badge tone="amber">
                    {expenses.length} {expenses.length === 1 ? 'lançamento' : 'lançamentos'}
                  </Badge>
                </div>
              </div>

              {onToggleMonthAudited ? (
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                    <input
                      id="expense-month-audited-checkbox"
                      type="checkbox"
                      checked={isMonthAudited}
                      onChange={() => {
                        void onToggleMonthAudited();
                      }}
                      className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                    />
                    <span>
                      {isMonthAudited
                        ? 'Mês auditado (fatura e extrato conferidos)'
                        : 'Marcar mês como auditado (após conferir fatura/extrato)'}
                    </span>
                  </label>
                </div>
              ) : null}
            </Card>

            <Button
              id="expense-new-btn"
              onClick={openNew}
              className="h-auto py-3 px-5 sm:self-stretch"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Adicionar gasto</span>
            </Button>
          </div>

          {/* Category Breakdown */}
          {summary.length > 0 ? (
            <Card className="space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Por categoria
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {summary.slice(0, 6).map((item) => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)] truncate pr-2">
                        {item.category} ({item.count})
                      </span>
                      <span className="font-tabular text-[var(--text-secondary)] shrink-0">
                        {formatCurrencyBrl(item.total)} · {item.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                        style={{ width: `${Math.min(100, item.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {/* Filters */}
          {expenses.length > 0 ? (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="expense-search"
                  type="search"
                  placeholder="Buscar categoria ou observação..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-9 pr-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <select
                id="expense-category-filter"
                aria-label="Filtrar por categoria"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none sm:w-48"
              >
                <option value="all">Todas as categorias</option>
                {summary.map((s) => (
                  <option key={s.category} value={s.category}>
                    {s.category}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* List */}
          {expenses.length === 0 ? (
            <EmptyState
              icon={Receipt}
              accent="amber"
              title="Nenhum gasto neste mês"
              description="Ao virar o mês, a lista começa limpa aqui enquanto os meses anteriores permanecem salvos no seletor de mês acima."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={openNew}>
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Registrar gasto</span>
                  </Button>
                  {inRouter ? (
                    <Link
                      to="/dados?tab=finance&section=expenses"
                      className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-sm font-medium border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>Importar gastos</span>
                    </Link>
                  ) : null}
                </div>
              }
            />
          ) : filtered.length === 0 ? (
            <Card className="py-8 text-center text-sm text-[var(--text-secondary)]">
              Nenhum gasto encontrado para o filtro atual.
            </Card>
          ) : (
            <Card className="p-0 overflow-hidden divide-y divide-[var(--border-subtle)]">
              {filtered.map((item) => {
                const isDeleting = pendingDeleteId === item.id;
                return (
                  <div
                    key={item.id}
                    className="px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.category}
                        </span>
                        {item.date ? (
                          <span className="text-xs text-[var(--text-muted)] font-tabular">
                            {item.date.split('-').reverse().join('/')}
                          </span>
                        ) : null}
                      </div>
                      {item.note ? (
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {item.note}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm sm:text-base font-semibold font-tabular text-[var(--text-primary)]">
                        {formatCurrencyBrl(item.amount)}
                      </span>

                      {isDeleting ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={async () => {
                              await onDelete(item.id);
                              setPendingDeleteId(null);
                            }}
                          >
                            Excluir
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPendingDeleteId(null)}
                          >
                            Não
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center">
                          <button
                            type="button"
                            aria-label={`Editar gasto ${item.category}`}
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir gasto ${item.category}`}
                            onClick={() => setPendingDeleteId(item.id)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger-primary)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </>
      )}

      {/* Modal Form */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar gasto' : 'Novo gasto'}
        titleId="expense-form-title"
        isDirty={isDirty}
        bodyClassName="px-5 py-5"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="expense-form"
              id="expense-save-btn"
              disabled={submitting}
            >
              {submitting
                ? 'Salvando...'
                : editing
                  ? 'Salvar alterações'
                  : 'Salvar gasto'}
            </Button>
          </div>
        }
      >
        <form id="expense-form" onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)]"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="expense-amount"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Valor (R$)
              </label>
              <input
                id="expense-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex.: 50,00"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                className={cn(INPUT_CLASS, 'font-tabular')}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="expense-date"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Data (opcional)
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={cn(INPUT_CLASS, 'font-tabular')}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="expense-category-select"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Categoria
            </label>
            <select
              id="expense-category-select"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className={INPUT_CLASS}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value={OTHER_CATEGORY_VALUE}>
                Outros (escrever nova categoria...)
              </option>
            </select>

            {selectedCategory === OTHER_CATEGORY_VALUE ? (
              <input
                id="expense-category"
                type="text"
                required
                placeholder="Escreva o nome da nova categoria..."
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className={INPUT_CLASS}
              />
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="expense-note"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Observação (opcional)
            </label>
            <input
              id="expense-note"
              type="text"
              placeholder="Ex.: detalhe ou observação opcional"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
