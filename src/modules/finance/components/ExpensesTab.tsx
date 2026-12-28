import { useMemo, useState, type FormEvent } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { Pencil, Plus, Receipt, Search, Trash2, Upload, X } from 'lucide-react';
import type { FinanceExpense } from '@/core/types/entities';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  cn,
} from '@/components/ui/primitives';
import {
  formatCurrencyBrl,
  parseCurrencyInput,
  summarizeExpensesByCategory,
} from '../utils';
import type { SaveExpenseInput } from '../repository';

interface ExpensesTabProps {
  monthKey: string;
  expenses: FinanceExpense[];
  categories: string[];
  onSave: (input: SaveExpenseInput, editingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function ExpensesTab({
  monthKey,
  expenses,
  categories,
  onSave,
  onDelete,
}: ExpensesTabProps) {
  const inRouter = useInRouterContext();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceExpense | null>(null);
  const [amountRaw, setAmountRaw] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openNew = () => {
    setEditing(null);
    setAmountRaw('');
    setCategory('');
    setDate('');
    setNote('');
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (item: FinanceExpense) => {
    setEditing(item);
    setAmountRaw(String(item.amount).replace('.', ','));
    setCategory(item.category);
    setDate(item.date ?? '');
    setNote(item.note ?? '');
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const amount = parseCurrencyInput(amountRaw);
    if (amount === 'invalid' || amount == null || amount <= 0) {
      setError('Informe um valor válido maior que zero (ex.: 33,31).');
      return;
    }
    if (!category.trim()) {
      setError('Escolha ou escreva uma categoria para o gasto.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(
        {
          month: monthKey,
          amount,
          category: category.trim(),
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
      {/* Header Summary */}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Total de gastos no mês</p>
            <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
              {formatCurrencyBrl(monthTotal)}
            </p>
          </div>
          <Badge tone="amber">
            {expenses.length} {expenses.length === 1 ? 'lançamento' : 'lançamentos'}
          </Badge>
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
          description="Registre seus gastos por categoria (predefinida ou livre) com observação opcional, ou importe suas anotações em texto."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={openNew}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Registrar primeiro gasto</span>
              </Button>
              {inRouter ? (
                <Link
                  to="/dados?tab=finance"
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-sm font-medium border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Importar arquivo</span>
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

      {/* Modal Form */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFormOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 id="expense-form-title" className="text-base font-semibold">
                {editing ? 'Editar gasto' : 'Novo gasto'}
              </h2>
              <button
                type="button"
                aria-label="Fechar formulário"
                onClick={() => setFormOpen(false)}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              id="expense-form"
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto px-5 py-5 space-y-4"
            >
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
                    placeholder="Ex.: 33,31"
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
                  htmlFor="expense-category"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Categoria (escolha ou escreva uma nova)
                </label>
                <input
                  id="expense-category"
                  type="text"
                  list="expense-categories-list"
                  required
                  placeholder="Ex.: Almoço, Locomoção, Pet..."
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={INPUT_CLASS}
                />
                <datalist id="expense-categories-list">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {categories.slice(0, 10).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-xs border cursor-pointer',
                        category.toLowerCase() === cat.toLowerCase()
                          ? 'bg-amber-50 border-amber-400 text-amber-900 dark:bg-amber-950/70 dark:border-amber-700 dark:text-amber-200'
                          : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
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
                  placeholder="Ex.: só 12 meu, acertado / 2x"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </form>

            <div className="px-5 py-4 safe-bottom border-t border-[var(--border-subtle)] flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                form="expense-form"
                id="expense-save-btn"
                disabled={submitting}
              >
                {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar gasto'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
