import { useMemo, useState, type FormEvent } from 'react';
import { Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import type {
  FinanceRecurringItem,
  RecurringFrequency,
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
  calculateMonthlyEquivalent,
  formatCurrencyBrl,
  FREQUENCY_LABELS,
  getDueMonthsForRecurring,
  isRecurringDueInMonth,
  MONTH_NAMES_LONG,
  parseCurrencyInput,
} from '../utils';
import type { SaveRecurringInput } from '../repository';

interface RecurringTabProps {
  monthKey: string;
  items: FinanceRecurringItem[];
  onSave: (input: SaveRecurringInput, editingId?: string) => Promise<void>;
  onToggleActive: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function RecurringTab({
  monthKey,
  items,
  onSave,
  onToggleActive,
  onDelete,
}: RecurringTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceRecurringItem | null>(null);
  const [name, setName] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [isFixedMonthly, setIsFixedMonthly] = useState(true);
  const [billingDayRaw, setBillingDayRaw] = useState('');
  const [billingMonth, setBillingMonth] = useState('1');
  const [note, setNote] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const currentSnapshot = JSON.stringify({
    name,
    amountRaw,
    frequency,
    isFixedMonthly,
    billingDayRaw,
    billingMonth,
    note,
  });

  const isDirty = formOpen && initialSnapshot !== '' && currentSnapshot !== initialSnapshot;

  const dueThisMonthTotal = useMemo(
    () =>
      Math.round(
        items
          .filter((item) => isRecurringDueInMonth(item, monthKey))
          .reduce((sum, item) => sum + item.amount, 0) * 100,
      ) / 100,
    [items, monthKey],
  );

  const monthlyEquivalentTotal = useMemo(
    () =>
      Math.round(
        items
          .filter((item) => item.active)
          .reduce((sum, item) => sum + calculateMonthlyEquivalent(item), 0) *
          100,
      ) / 100,
    [items],
  );

  const openNew = () => {
    const nextMonth = String(Number(monthKey.split('-')[1] || 1));
    setEditing(null);
    setName('');
    setAmountRaw('');
    setFrequency('monthly');
    setIsFixedMonthly(true);
    setBillingDayRaw('');
    setBillingMonth(nextMonth);
    setNote('');
    setError(null);
    setInitialSnapshot(
      JSON.stringify({
        name: '',
        amountRaw: '',
        frequency: 'monthly',
        isFixedMonthly: true,
        billingDayRaw: '',
        billingMonth: nextMonth,
        note: '',
      }),
    );
    setFormOpen(true);
  };

  const openEdit = (item: FinanceRecurringItem) => {
    const nextAmt = String(item.amount).replace('.', ',');
    const nextDay = item.billingDay != null ? String(item.billingDay) : '';
    const nextMonth = String(item.billingMonth ?? 1);
    const nextNote = item.note ?? '';
    const nextFixed = item.isFixedMonthly ?? false;
    setEditing(item);
    setName(item.name);
    setAmountRaw(nextAmt);
    setFrequency(item.frequency);
    setIsFixedMonthly(nextFixed);
    setBillingDayRaw(nextDay);
    setBillingMonth(nextMonth);
    setNote(nextNote);
    setError(null);
    setInitialSnapshot(
      JSON.stringify({
        name: item.name,
        amountRaw: nextAmt,
        frequency: item.frequency,
        isFixedMonthly: nextFixed,
        billingDayRaw: nextDay,
        billingMonth: nextMonth,
        note: nextNote,
      }),
    );
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Informe o nome da assinatura ou cobrança.');
      return;
    }
    const amount = parseCurrencyInput(amountRaw);
    if (amount === 'invalid' || amount == null || amount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    let billingDay: number | null = null;
    if (billingDayRaw.trim()) {
      const parsed = Math.round(Number(billingDayRaw));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 31) {
        setError('Informe um dia de cobrança entre 1 e 31.');
        return;
      }
      billingDay = parsed;
    }

    await onSave(
      {
        name: name.trim(),
        amount,
        frequency,
        billingDay,
        billingMonth: frequency === 'monthly' ? null : Number(billingMonth),
        note: note.trim() || undefined,
        active: editing?.active ?? true,
        isFixedMonthly: frequency === 'monthly' ? isFixedMonthly : undefined,
      },
      editing?.id,
    );
    setFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Cobrança neste mês</p>
          <p className="text-xl font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
            {formatCurrencyBrl(dueThisMonthTotal)}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Custo mensal equivalente</p>
          <p className="text-xl font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
            {formatCurrencyBrl(monthlyEquivalentTotal)}
          </p>
        </Card>

        <Button
          id="recurring-new-btn"
          onClick={openNew}
          className="h-auto py-3 px-5 sm:self-stretch"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nova assinatura</span>
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Repeat}
          accent="amber"
          title="Nenhuma assinatura recorrente ainda"
          description="Cadastre assinaturas mensais, trimestrais ou anuais para acompanhar o custo mensal e prever renovações."
          action={
            <Button onClick={openNew}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Adicionar recorrente</span>
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden divide-y divide-[var(--border-subtle)]">
          {items.map((item) => {
            const dueNow = isRecurringDueInMonth(item, monthKey);
            const showDueBadge =
              dueNow && !(item.frequency === 'monthly' && item.isFixedMonthly);
            const monthlyEq = calculateMonthlyEquivalent(item);
            const isDeleting = pendingDeleteId === item.id;

            return (
              <div
                key={item.id}
                className={cn(
                  'px-4 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3',
                  !item.active && 'opacity-60',
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.name}
                    </span>
                    <Badge tone={dueNow ? 'emerald' : 'neutral'}>
                      {FREQUENCY_LABELS[item.frequency]}
                    </Badge>
                    {showDueBadge ? (
                      <Badge tone="amber">Vence neste mês</Badge>
                    ) : null}
                    {!item.active ? <Badge>Pausada</Badge> : null}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {getDueMonthsForRecurring(item)}
                    {item.billingDay != null
                      ? ` · dia ${String(item.billingDay).padStart(2, '0')}`
                      : ''}
                    {item.frequency !== 'monthly'
                      ? ` · equivale a ${formatCurrencyBrl(monthlyEq)}/mês`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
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
                        aria-label={
                          item.active
                            ? `Pausar ${item.name}`
                            : `Reativar ${item.name}`
                        }
                        onClick={() => onToggleActive(item.id)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        {item.active ? (
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Editar ${item.name}`}
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir ${item.name}`}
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
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar assinatura' : 'Nova assinatura recorrente'}
        titleId="recurring-form-title"
        isDirty={isDirty}
        bodyClassName="px-5 py-5"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="recurring-form" id="rec-save-btn">
              {editing ? 'Salvar alterações' : 'Salvar assinatura'}
            </Button>
          </div>
        }
      >
        <form id="recurring-form" onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)]"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="rec-name"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Nome
            </label>
            <input
              id="rec-name"
              type="text"
              required
              placeholder="Ex.: Serviço ou assinatura"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="rec-amount"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Valor da cobrança (R$)
              </label>
              <input
                id="rec-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex.: 49,90"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                className={cn(INPUT_CLASS, 'font-tabular')}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="rec-frequency"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Periodicidade
              </label>
              <select
                id="rec-frequency"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as RecurringFrequency)
                }
                className={INPUT_CLASS}
              >
                <option value="monthly">Mensal</option>
                <option value="quarterly">Trimestral</option>
                <option value="annual">Anual</option>
              </select>
            </div>
          </div>

          {frequency === 'monthly' ? (
            <label className="flex items-start gap-2.5 rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                id="rec-is-fixed-monthly"
                type="checkbox"
                checked={isFixedMonthly}
                onChange={(e) => setIsFixedMonthly(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-primary)]"
              />
              <span>
                <strong className="text-[var(--text-primary)] font-medium">
                  É recorrente?
                </strong>{' '}
                Quando marcado, não exibe o alerta amarelo &quot;Vence neste mês&quot;.
              </span>
            </label>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="rec-day"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Dia da cobrança (opcional)
              </label>
              <input
                id="rec-day"
                type="number"
                min={1}
                max={31}
                placeholder="Ex.: 10"
                value={billingDayRaw}
                onChange={(e) => setBillingDayRaw(e.target.value)}
                className={cn(INPUT_CLASS, 'font-tabular')}
              />
            </div>

            {frequency !== 'monthly' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="rec-month"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {frequency === 'annual'
                    ? 'Mês de renovação'
                    : 'Mês de referência'}
                </label>
                <select
                  id="rec-month"
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {MONTH_NAMES_LONG.map((label, idx) => (
                    <option key={label} value={String(idx + 1)}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-note"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Observação (opcional)
            </label>
            <input
              id="rec-note"
              type="text"
              placeholder="Ex.: observação opcional"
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
