import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  FinanceBill,
  FinanceBillCheck,
  FinanceRecurringItem,
  FinanceSettlementItem,
  FinanceSettlementPerson,
} from '@/core/types/entities';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  cn,
} from '@/components/ui/primitives';
import {
  formatCurrencyBrl,
  FREQUENCY_LABELS,
  isRecurringDueInMonth,
  mergeBillsWithMonthChecks,
  parseCurrencyInput,
} from '../utils';
import {
  computeSettlementSummary,
  formatSettlementDayWindow,
  formatSignedCurrencyBrl,
} from '../settlementsUtils';
import type { SaveBillInput } from '../repository';

interface BillsTabProps {
  monthKey: string;
  bills: FinanceBill[];
  checks: FinanceBillCheck[];
  recurringItems: FinanceRecurringItem[];
  settlementPeople: FinanceSettlementPerson[];
  settlementItems: FinanceSettlementItem[];
  settledByPersonId: Record<string, boolean>;
  onTogglePaid: (billId: string) => Promise<void>;
  onTogglePersonSettled: (personId: string) => Promise<void>;
  onSaveBill: (input: SaveBillInput, editingId?: string) => Promise<void>;
  onDeleteBill: (id: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function BillsTab({
  monthKey,
  bills,
  checks,
  recurringItems,
  settlementPeople,
  settlementItems,
  settledByPersonId,
  onTogglePaid,
  onTogglePersonSettled,
  onSaveBill,
  onDeleteBill,
}: BillsTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceBill | null>(null);
  const [name, setName] = useState('');
  const [dueDayRaw, setDueDayRaw] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const merged = useMemo(
    () => mergeBillsWithMonthChecks(bills, checks, monthKey),
    [bills, checks, monthKey],
  );

  const dueRecurringThisMonth = useMemo(
    () =>
      recurringItems
        .filter((item) => isRecurringDueInMonth(item, monthKey))
        .sort((a, b) => (a.billingDay ?? 99) - (b.billingDay ?? 99)),
    [recurringItems, monthKey],
  );

  const settlementsSummary = useMemo(
    () =>
      settlementPeople.map((person) => {
        const items = settlementItems.filter((i) => i.personId === person.id);
        return {
          person,
          summary: computeSettlementSummary(person, items),
          settled: Boolean(settledByPersonId[person.id]),
        };
      }),
    [settlementPeople, settlementItems, settledByPersonId],
  );

  const paidCount = merged.filter((item) => item.paid).length;
  const progressPct =
    merged.length > 0 ? Math.round((paidCount / merged.length) * 100) : 0;

  const openNew = () => {
    setEditing(null);
    setName('');
    setDueDayRaw('');
    setAmountRaw('');
    setNote('');
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (bill: FinanceBill) => {
    setEditing(bill);
    setName(bill.name);
    setDueDayRaw(bill.dueDay != null ? String(bill.dueDay) : '');
    setAmountRaw(
      bill.defaultAmount != null
        ? String(bill.defaultAmount).replace('.', ',')
        : '',
    );
    setNote(bill.note ?? '');
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Informe o nome da conta.');
      return;
    }

    let dueDay: number | null = null;
    if (dueDayRaw.trim()) {
      const parsed = Math.round(Number(dueDayRaw));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 31) {
        setError('Informe um dia de vencimento entre 1 e 31.');
        return;
      }
      dueDay = parsed;
    }

    const defaultAmount = parseCurrencyInput(amountRaw);
    if (defaultAmount === 'invalid') {
      setError('Informe um valor estimado válido.');
      return;
    }

    await onSaveBill(
      {
        name: name.trim(),
        dueDay,
        defaultAmount,
        note: note.trim() || undefined,
      },
      editing?.id,
    );
    setFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-[var(--text-muted)]">
                Progresso das contas neste mês
              </p>
              <p className="text-lg font-semibold font-tabular text-[var(--text-primary)]">
                {paidCount} de {merged.length} pagas
              </p>
            </div>
            <Badge>Reseta todo mês</Badge>
          </div>
          <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </Card>

        <Button
          id="bill-new-btn"
          onClick={openNew}
          className="h-auto py-3 px-5 sm:self-stretch"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nova conta fixa</span>
        </Button>
      </div>

      {merged.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          accent="amber"
          title="Nenhuma conta fixa cadastrada"
          description="Adicione suas contas mensais (telefone, cartão, plano, etc.). As marcações de pago reiniciam automaticamente a cada novo mês."
          action={
            <Button onClick={openNew}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Cadastrar primeira conta</span>
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden divide-y divide-[var(--border-subtle)]">
          {merged.map(({ bill, paid }) => {
            const isDeleting = pendingDeleteId === bill.id;
            return (
              <div
                key={bill.id}
                className={cn(
                  'px-4 py-3.5 flex items-center justify-between gap-3',
                  paid && 'opacity-70',
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    id={`bill-check-${bill.id}`}
                    aria-label={
                      paid
                        ? `Desmarcar ${bill.name} como paga`
                        : `Marcar ${bill.name} como paga`
                    }
                    aria-pressed={paid}
                    onClick={() => onTogglePaid(bill.id)}
                    className={cn(
                      'w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer',
                      paid
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                        : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]',
                    )}
                  >
                    {paid ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : null}
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'text-sm font-semibold text-[var(--text-primary)]',
                          paid && 'line-through',
                        )}
                      >
                        {bill.name}
                      </span>
                      {bill.dueDay != null ? (
                        <Badge>Dia {String(bill.dueDay).padStart(2, '0')}</Badge>
                      ) : null}
                    </div>
                    {bill.note ? (
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {bill.note}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {bill.defaultAmount != null ? (
                    <span className="text-sm font-semibold font-tabular text-[var(--text-primary)]">
                      {formatCurrencyBrl(bill.defaultAmount)}
                    </span>
                  ) : null}

                  {isDeleting ? (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={async () => {
                          await onDeleteBill(bill.id);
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
                        aria-label={`Editar conta ${bill.name}`}
                        onClick={() => openEdit(bill)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir conta ${bill.name}`}
                        onClick={() => setPendingDeleteId(bill.id)}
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

      {/* Integrated Family Settlements for This Month */}
      {settlementsSummary.length > 0 ? (
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Users className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Acertos integrados deste mês</span>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {settlementsSummary.map(({ person, summary, settled }) => (
              <li
                key={person.id}
                className={cn(
                  'py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm',
                  settled && 'opacity-70',
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label={
                      settled
                        ? `Desmarcar acerto com ${person.name}`
                        : `Marcar acerto com ${person.name} como concluído`
                    }
                    aria-pressed={settled}
                    onClick={() => onTogglePersonSettled(person.id)}
                    className={cn(
                      'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer',
                      settled
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                        : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]',
                    )}
                  >
                    {settled ? (
                      <Check className="w-3 h-3" aria-hidden="true" />
                    ) : null}
                  </button>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'font-medium text-[var(--text-primary)] truncate',
                        settled && 'line-through',
                      )}
                    >
                      Acerto — {person.name}
                    </span>
                    <Badge>{formatSettlementDayWindow(person)}</Badge>
                  </div>
                </div>
                <span
                  className={cn(
                    'font-semibold font-tabular shrink-0',
                    summary.netBalance > 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : summary.netBalance < 0
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-[var(--text-primary)]',
                  )}
                >
                  {formatSignedCurrencyBrl(summary.netBalance)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Integrated Recurring Charges Due This Month */}
      {dueRecurringThisMonth.length > 0 ? (
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Repeat className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Cobranças recorrentes previstas neste mês</span>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {dueRecurringThisMonth.map((item) => (
              <li
                key={item.id}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-medium text-[var(--text-primary)] truncate">
                    {item.name}
                  </span>
                  <Badge>{FREQUENCY_LABELS[item.frequency]}</Badge>
                  {item.billingDay != null ? (
                    <span className="text-xs text-[var(--text-muted)]">
                      dia {String(item.billingDay).padStart(2, '0')}
                    </span>
                  ) : null}
                </div>
                <span className="font-semibold font-tabular text-[var(--text-primary)] shrink-0">
                  {formatCurrencyBrl(item.amount)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Modal Form */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bill-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFormOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 id="bill-form-title" className="text-base font-semibold">
                {editing ? 'Editar conta fixa' : 'Nova conta fixa'}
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
              id="bill-form"
              onSubmit={handleSubmit}
              className="px-5 py-5 space-y-4"
            >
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
                  htmlFor="bill-name"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nome da conta
                </label>
                <input
                  id="bill-name"
                  type="text"
                  required
                  placeholder="Ex.: Celular, Cartão, Financiamento"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="bill-due-day"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Dia de vencimento (opcional)
                  </label>
                  <input
                    id="bill-due-day"
                    type="number"
                    min={1}
                    max={31}
                    placeholder="Ex.: 10"
                    value={dueDayRaw}
                    onChange={(e) => setDueDayRaw(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="bill-amount"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Valor estimado (opcional)
                  </label>
                  <input
                    id="bill-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex.: 65,00"
                    value={amountRaw}
                    onChange={(e) => setAmountRaw(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bill-note"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Observação (opcional)
                </label>
                <input
                  id="bill-note"
                  type="text"
                  placeholder="Ex.: débito automático"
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
              <Button type="submit" form="bill-form" id="bill-save-btn">
                {editing ? 'Salvar alterações' : 'Salvar conta'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
