import { useMemo, useState, type FormEvent } from 'react';
import {
  CopyPlus,
  KeyRound,
  Lock,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FinanceInvestmentSnapshot,
  InvestmentEntry,
} from '@/core/types/entities';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  cn,
} from '@/components/ui/primitives';
import { formatCurrencyBrl, parseCurrencyInput } from '../utils';
import {
  DEFAULT_INVESTMENT_GROUPS,
  formatSignedCurrencyBrl,
  summarizeInvestmentSnapshot,
} from '../settlementsUtils';
import type { SaveInvestmentEntryInput } from '../settlementsRepository';
import { InvestmentsLockGate } from './InvestmentsLockGate';

interface InvestmentsTabProps {
  monthKey: string;
  snapshot: FinanceInvestmentSnapshot | null;
  previousSnapshot: FinanceInvestmentSnapshot | null;
  onSaveEntry: (input: SaveInvestmentEntryInput) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onCopyPreviousMonth: () => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

function InvestmentsContent({
  snapshot,
  previousSnapshot,
  onSaveEntry,
  onDeleteEntry,
  onCopyPreviousMonth,
  lockNow,
  openChangeLock,
}: InvestmentsTabProps & {
  lockNow: () => void;
  openChangeLock: () => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InvestmentEntry | null>(null);
  const [group, setGroup] = useState<string>(DEFAULT_INVESTMENT_GROUPS[0]);
  const [asset, setAsset] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [recordedOn, setRecordedOn] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const summary = useMemo(
    () => summarizeInvestmentSnapshot(snapshot),
    [snapshot],
  );
  const prevSummary = useMemo(
    () => summarizeInvestmentSnapshot(previousSnapshot),
    [previousSnapshot],
  );

  const delta =
    previousSnapshot && prevSummary.total > 0 && summary.total > 0
      ? Math.round((summary.total - prevSummary.total) * 100) / 100
      : null;

  const groupedEntries = useMemo(() => {
    const entries = snapshot?.entries ?? [];
    const groups = new Map<string, InvestmentEntry[]>();
    for (const entry of entries) {
      const name = entry.group.trim() || 'Outros';
      const list = groups.get(name) ?? [];
      list.push(entry);
      groups.set(name, list);
    }
    return summary.groups.map((g) => ({
      ...g,
      entries: groups.get(g.group) ?? [],
    }));
  }, [snapshot, summary.groups]);

  const openNew = (defaultGroup = 'Investido') => {
    setEditing(null);
    setGroup(defaultGroup);
    setAsset('');
    setAmountRaw('');
    setRecordedOn('');
    setNote('');
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (entry: InvestmentEntry) => {
    setEditing(entry);
    setGroup(entry.group);
    setAsset(entry.asset);
    setAmountRaw(String(entry.amount).replace('.', ','));
    setRecordedOn(entry.recordedOn ?? '');
    setNote(entry.note ?? '');
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!group.trim()) {
      setError('Informe o grupo (ex.: Reserva, Investido).');
      return;
    }
    if (!asset.trim()) {
      setError('Informe o nome do ativo (ex.: Selic 2031, WRLD11).');
      return;
    }
    const amount = parseCurrencyInput(amountRaw);
    if (amount === 'invalid' || amount == null || amount < 0) {
      setError('Informe um valor válido.');
      return;
    }
    await onSaveEntry({
      id: editing?.id,
      group: group.trim(),
      asset: asset.trim(),
      amount,
      recordedOn: recordedOn || undefined,
      note: note.trim() || undefined,
    });
    setFormOpen(false);
  };

  const entriesCount = snapshot?.entries.length ?? 0;

  return (
    <div className="space-y-4">
      {/* Header Summary + Security Actions */}
      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)]">
              Patrimônio total no mês
            </p>
            <p className="text-2xl sm:text-3xl font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
              {formatCurrencyBrl(summary.total)}
            </p>
            {delta != null ? (
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Variação vs. snapshot anterior:{' '}
                <strong
                  className={cn(
                    'font-tabular',
                    delta >= 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300',
                  )}
                >
                  {formatSignedCurrencyBrl(delta)}
                </strong>
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              id="investments-change-lock-btn"
              onClick={openChangeLock}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Alterar bloqueio</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              id="investments-lock-now-btn"
              onClick={lockNow}
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bloquear</span>
            </Button>
            <Button
              size="sm"
              id="investments-add-btn"
              onClick={() => openNew('Investido')}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Adicionar ativo</span>
            </Button>
          </div>
        </div>

        {summary.groups.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-3 border-t border-[var(--border-subtle)]">
            {summary.groups.map((g) => (
              <div
                key={g.group}
                className="rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-3 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    {g.group}
                  </span>
                  <span className="font-tabular text-[var(--text-muted)]">
                    {g.percent}%
                  </span>
                </div>
                <p className="text-sm font-semibold font-tabular text-[var(--text-primary)]">
                  {formatCurrencyBrl(g.total)}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      {entriesCount === 0 ? (
        <EmptyState
          icon={PiggyBank}
          accent="emerald"
          title="Nenhum registro de patrimônio neste mês"
          description="Anote seus ativos agrupados por Reserva, Investido, Fluxo de caixa ou Apostas para acompanhar sua evolução mensal."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {previousSnapshot && previousSnapshot.entries.length > 0 ? (
                <Button
                  variant="secondary"
                  id="investments-copy-prev-btn"
                  onClick={onCopyPreviousMonth}
                >
                  <CopyPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Copiar mês anterior</span>
                </Button>
              ) : null}
              <Button onClick={() => openNew('Reserva')}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Adicionar primeiro ativo</span>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-4">
          {groupedEntries.map((groupBlock) => (
            <Card key={groupBlock.group} className="p-0 overflow-hidden">
              <div className="px-4 py-3 bg-[var(--surface-subtle)]/70 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {groupBlock.group}
                  </h3>
                  <Badge>{groupBlock.percent}%</Badge>
                </div>
                <span className="text-sm font-semibold font-tabular text-[var(--text-primary)]">
                  {formatCurrencyBrl(groupBlock.total)}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {groupBlock.entries.map((entry) => {
                  const isDeleting = pendingDeleteId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            {entry.asset}
                          </span>
                          {entry.recordedOn ? (
                            <span className="text-xs font-tabular text-[var(--text-muted)]">
                              {entry.recordedOn.split('-').reverse().join('/')}
                            </span>
                          ) : null}
                        </div>
                        {entry.note ? (
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            {entry.note}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-semibold font-tabular text-[var(--text-primary)]">
                          {formatCurrencyBrl(entry.amount)}
                        </span>

                        {isDeleting ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={async () => {
                                await onDeleteEntry(entry.id);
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
                              aria-label={`Editar ${entry.asset}`}
                              onClick={() => openEdit(entry)}
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Excluir ${entry.asset}`}
                              onClick={() => setPendingDeleteId(entry.id)}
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
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Asset Modal */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inv-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFormOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 id="inv-form-title" className="text-base font-semibold">
                {editing ? 'Editar ativo' : 'Adicionar ativo'}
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
              id="inv-form"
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

              <div className="space-y-2">
                <label
                  htmlFor="inv-group"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Grupo
                </label>
                <input
                  id="inv-group"
                  type="text"
                  required
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className={INPUT_CLASS}
                />
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_INVESTMENT_GROUPS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGroup(g)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-xs border cursor-pointer',
                        group.toLowerCase() === g.toLowerCase()
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-950/70 dark:border-emerald-700 dark:text-emerald-200'
                          : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
                      )}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inv-asset"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Ativo
                </label>
                <input
                  id="inv-asset"
                  type="text"
                  required
                  placeholder="Ex.: Selic 2031, ETF WRLD11, Caixinha"
                  value={asset}
                  onChange={(e) => setAsset(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inv-amount"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Valor atual (R$)
                  </label>
                  <input
                    id="inv-amount"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="Ex.: 1500,00"
                    value={amountRaw}
                    onChange={(e) => setAmountRaw(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="inv-date"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Data da cotação (opcional)
                  </label>
                  <input
                    id="inv-date"
                    type="date"
                    value={recordedOn}
                    onChange={(e) => setRecordedOn(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inv-note"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Observação (opcional)
                </label>
                <input
                  id="inv-note"
                  type="text"
                  placeholder="Ex.: aporte mensal"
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
              <Button type="submit" form="inv-form" id="inv-save-btn">
                {editing ? 'Salvar alterações' : 'Salvar ativo'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function InvestmentsTab(props: InvestmentsTabProps) {
  return (
    <InvestmentsLockGate>
      {({ lockNow, openChangeLock }) => (
        <InvestmentsContent
          {...props}
          lockNow={lockNow}
          openChangeLock={openChangeLock}
        />
      )}
    </InvestmentsLockGate>
  );
}
