import { useMemo, useState, type FormEvent } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  AlertTriangle,
  CopyPlus,
  KeyRound,
  Lock,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  FinanceInvestmentSnapshot,
  InvestmentCurrency,
  InvestmentEntry,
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
  formatCurrencyByCode,
  formatIsoToDayMonth,
  parseCurrencyInput,
  parseShortDayMonth,
} from '../utils';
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
  monthKey,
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
  const inRouter = useInRouterContext();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InvestmentEntry | null>(null);
  const [group, setGroup] = useState<string>(DEFAULT_INVESTMENT_GROUPS[0]);
  const [asset, setAsset] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [currency, setCurrency] = useState<InvestmentCurrency>('BRL');
  const [checkDateRaw, setCheckDateRaw] = useState('');
  const [note, setNote] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const selectedYear = monthKey.split('-')[0];

  const isDirty =
    formOpen &&
    initialSnapshot !== '' &&
    JSON.stringify({ group, asset, amountRaw, currency, checkDateRaw, note }) !==
      initialSnapshot;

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
    setCurrency('BRL');
    setCheckDateRaw('');
    setNote('');
    setError(null);
    setInitialSnapshot(
      JSON.stringify({
        group: defaultGroup,
        asset: '',
        amountRaw: '',
        currency: 'BRL',
        checkDateRaw: '',
        note: '',
      }),
    );
    setFormOpen(true);
  };

  const openEdit = (entry: InvestmentEntry) => {
    const nextAmt = entry.pendingValue
      ? ''
      : String(entry.amount).replace('.', ',');
    const nextCurr: InvestmentCurrency = entry.currency ?? 'BRL';
    const nextDate = formatIsoToDayMonth(entry.recordedOn);
    const nextNote = entry.note ?? '';
    setEditing(entry);
    setGroup(entry.group);
    setAsset(entry.asset);
    setAmountRaw(nextAmt);
    setCurrency(nextCurr);
    setCheckDateRaw(nextDate);
    setNote(nextNote);
    setError(null);
    setInitialSnapshot(
      JSON.stringify({
        group: entry.group,
        asset: entry.asset,
        amountRaw: nextAmt,
        currency: nextCurr,
        checkDateRaw: nextDate,
        note: nextNote,
      }),
    );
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
      setError('Informe o nome do ativo.');
      return;
    }
    const amount = parseCurrencyInput(amountRaw);
    if (amount === 'invalid' || amount == null || amount < 0) {
      setError('Informe um valor válido.');
      return;
    }
    const parsedDate = parseShortDayMonth(checkDateRaw, monthKey);
    if (!parsedDate || parsedDate === 'invalid') {
      setError('Informe a data de conferência obrigatória no formato DD/MM.');
      return;
    }

    await onSaveEntry({
      id: editing?.id,
      group: group.trim(),
      asset: asset.trim(),
      amount,
      currency,
      pendingValue: false,
      recordedOn: parsedDate,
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
          <div className="space-y-1">
            <p className="text-xs text-[var(--text-muted)]">
              Patrimônio conferido no mês (BRL)
            </p>
            <div className="flex flex-wrap items-baseline gap-3">
              <p className="text-2xl sm:text-3xl font-semibold font-tabular text-[var(--text-primary)]">
                {formatCurrencyBrl(summary.total)}
              </p>
              {summary.totalUsd > 0 ? (
                <Badge tone="sky" className="font-tabular text-xs py-1">
                  + {formatCurrencyByCode(summary.totalUsd, 'USD')}
                </Badge>
              ) : null}
            </div>
            {delta != null ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Variação vs. mês anterior (BRL):{' '}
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
            {summary.pendingCount > 0 ? (
              <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {summary.pendingCount}{' '}
                  {summary.pendingCount === 1
                    ? 'ativo pré-preenchido aguardando valor e data de conferência'
                    : 'ativos pré-preenchidos aguardando valor e data de conferência'}
                </span>
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {inRouter ? (
              <Link
                to="/dados?tab=finance&section=investments"
                id="investments-import-link"
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Importar</span>
              </Link>
            ) : null}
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
                {g.totalUsd > 0 ? (
                  <p className="text-xs font-medium font-tabular text-sky-700 dark:text-sky-300">
                    {formatCurrencyByCode(g.totalUsd, 'USD')}
                  </p>
                ) : null}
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
          description="Adicione seus ativos por grupo (ex.: Reserva, Investido, Fluxo de caixa, Outros) ou importe seu histórico."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {previousSnapshot && previousSnapshot.entries.length > 0 ? (
                <Button
                  variant="secondary"
                  id="investments-copy-prev-btn"
                  onClick={onCopyPreviousMonth}
                >
                  <CopyPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Trazer ativos do mês anterior</span>
                </Button>
              ) : null}
              {inRouter ? (
                <Link
                  to="/dados?tab=finance&section=investments"
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-sm font-medium border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Importar histórico</span>
                </Link>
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
                <div className="flex items-center gap-2">
                  {groupBlock.totalUsd > 0 ? (
                    <span className="text-xs font-semibold font-tabular text-sky-700 dark:text-sky-300">
                      {formatCurrencyByCode(groupBlock.totalUsd, 'USD')}
                    </span>
                  ) : null}
                  <span className="text-sm font-semibold font-tabular text-[var(--text-primary)]">
                    {formatCurrencyBrl(groupBlock.total)}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {groupBlock.entries.map((entry) => {
                  const isDeleting = pendingDeleteId === entry.id;
                  const entryCurrency: InvestmentCurrency = entry.currency ?? 'BRL';
                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        'px-4 py-3 flex items-center justify-between gap-3',
                        entry.pendingValue && 'bg-amber-50/45 dark:bg-amber-950/20',
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            {entry.asset}
                          </span>
                          {entryCurrency === 'USD' ? (
                            <Badge tone="sky">USD</Badge>
                          ) : null}
                          {entry.pendingValue ? (
                            <Badge tone="amber">Pendente</Badge>
                          ) : entry.recordedOn ? (
                            <span className="text-xs font-tabular text-[var(--text-muted)]">
                              Conferido em {formatIsoToDayMonth(entry.recordedOn)}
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
                        {entry.pendingValue ? (
                          <button
                            type="button"
                            onClick={() => openEdit(entry)}
                            className="text-xs font-medium text-amber-700 dark:text-amber-300 underline cursor-pointer"
                          >
                            Preencher
                          </button>
                        ) : (
                          <span className="text-sm font-semibold font-tabular text-[var(--text-primary)]">
                            {formatCurrencyByCode(entry.amount, entryCurrency)}
                          </span>
                        )}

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
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar ativo' : 'Adicionar ativo'}
        titleId="inv-form-title"
        isDirty={isDirty}
        bodyClassName="px-5 py-5"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="inv-form" id="inv-save-btn">
              {editing ? 'Salvar alterações' : 'Salvar ativo'}
            </Button>
          </div>
        }
      >
        <form id="inv-form" onSubmit={handleSubmit} className="space-y-4">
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
              placeholder="Ex.: Nome do investimento ou conta"
              value={asset}
              onChange={(e) => setAsset(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
            <div className="space-y-1.5">
              <label
                htmlFor="inv-currency"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Moeda
              </label>
              <select
                id="inv-currency"
                value={currency}
                onChange={(e) =>
                  setCurrency(e.target.value as InvestmentCurrency)
                }
                className={INPUT_CLASS}
              >
                <option value="BRL">R$ (BRL)</option>
                <option value="USD">US$ (USD)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="inv-amount"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Valor atual ({currency === 'USD' ? 'US$' : 'R$'})
              </label>
              <input
                id="inv-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex.: 1000,00"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                className={cn(INPUT_CLASS, 'font-tabular')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="inv-date"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Data de conferência * (DD/MM — ano {selectedYear} automático)
            </label>
            <input
              id="inv-date"
              type="text"
              inputMode="numeric"
              required
              placeholder="Ex.: 15/12"
              value={checkDateRaw}
              onChange={(e) => setCheckDateRaw(e.target.value)}
              className={cn(INPUT_CLASS, 'font-tabular')}
            />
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
