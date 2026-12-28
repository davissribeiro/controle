import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Layers,
  Pencil,
  Plus,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  FinanceSettlementItem,
  FinanceSettlementPerson,
  SettlementDirection,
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
  computeSettlementSummary,
  formatSettlementDayWindow,
  formatSettlementShareText,
  formatSignedCurrencyBrl,
} from '../settlementsUtils';
import type {
  SavePersonInput,
  SaveSettlementItemInput,
} from '../settlementsRepository';

interface SettlementsTabProps {
  monthKey: string;
  people: FinanceSettlementPerson[];
  items: FinanceSettlementItem[];
  settledByPersonId: Record<string, boolean>;
  onSavePerson: (input: SavePersonInput, editingId?: string) => Promise<void>;
  onDeletePerson: (id: string) => Promise<void>;
  onSaveItem: (
    input: SaveSettlementItemInput,
    editingId?: string,
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onTogglePersonSettled: (personId: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function SettlementsTab({
  monthKey,
  people,
  items,
  settledByPersonId,
  onSavePerson,
  onDeletePerson,
  onSaveItem,
  onDeleteItem,
  onTogglePersonSettled,
}: SettlementsTabProps) {
  const [selectedPersonId, setSelectedPersonId] = useState<string>('');

  // Person modal state
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] =
    useState<FinanceSettlementPerson | null>(null);
  const [personName, setPersonName] = useState('');
  const [dayMin, setDayMin] = useState('8');
  const [dayMax, setDayMax] = useState('10');
  const [allowanceRaw, setAllowanceRaw] = useState('');
  const [allowanceLabel, setAllowanceLabel] = useState('auxílio');
  const [personError, setPersonError] = useState<string | null>(null);
  const [confirmDeletePerson, setConfirmDeletePerson] = useState(false);

  // Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FinanceSettlementItem | null>(
    null,
  );
  const [direction, setDirection] = useState<SettlementDirection>('debit');
  const [amountRaw, setAmountRaw] = useState('');
  const [description, setDescription] = useState('');
  const [occurredOn, setOccurredOn] = useState('');
  const [installmentsRaw, setInstallmentsRaw] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const [pendingDeleteItemId, setPendingDeleteItemId] = useState<string | null>(
    null,
  );

  // Share modal state
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (people.length === 0) {
      setSelectedPersonId('');
      return;
    }
    if (!people.some((p) => p.id === selectedPersonId)) {
      setSelectedPersonId(people[0].id);
    }
  }, [people, selectedPersonId]);

  const activePerson = useMemo(
    () => people.find((p) => p.id === selectedPersonId) ?? null,
    [people, selectedPersonId],
  );

  const personItems = useMemo(
    () =>
      activePerson
        ? items.filter((item) => item.personId === activePerson.id)
        : [],
    [activePerson, items],
  );

  const summary = useMemo(
    () =>
      activePerson ? computeSettlementSummary(activePerson, personItems) : null,
    [activePerson, personItems],
  );

  const shareText = useMemo(
    () =>
      activePerson
        ? formatSettlementShareText(activePerson, monthKey, personItems)
        : '',
    [activePerson, monthKey, personItems],
  );

  const openNewPerson = () => {
    setEditingPerson(null);
    setPersonName('');
    setDayMin('8');
    setDayMax('10');
    setAllowanceRaw('');
    setAllowanceLabel('auxílio');
    setPersonError(null);
    setConfirmDeletePerson(false);
    setPersonModalOpen(true);
  };

  const openEditPerson = (person: FinanceSettlementPerson) => {
    setEditingPerson(person);
    setPersonName(person.name);
    setDayMin(String(person.settlementDayMin));
    setDayMax(String(person.settlementDayMax));
    setAllowanceRaw(
      person.allowanceAmount != null
        ? String(person.allowanceAmount).replace('.', ',')
        : '',
    );
    setAllowanceLabel(person.allowanceLabel ?? 'auxílio');
    setPersonError(null);
    setConfirmDeletePerson(false);
    setPersonModalOpen(true);
  };

  const handleSavePerson = async (e: FormEvent) => {
    e.preventDefault();
    setPersonError(null);
    if (!personName.trim()) {
      setPersonError('Informe o nome da pessoa ou grupo.');
      return;
    }
    const min = Math.round(Number(dayMin));
    const max = Math.round(Number(dayMax));
    if (
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min < 1 ||
      min > 31 ||
      max < 1 ||
      max > 31
    ) {
      setPersonError('Informe dias de acerto entre 1 e 31.');
      return;
    }

    const allowance = parseCurrencyInput(allowanceRaw);
    if (allowance === 'invalid') {
      setPersonError('Informe um valor válido para o auxílio.');
      return;
    }

    await onSavePerson(
      {
        name: personName.trim(),
        settlementDayMin: min,
        settlementDayMax: max,
        allowanceAmount: allowance,
        allowanceLabel: allowanceLabel.trim() || 'auxílio',
      },
      editingPerson?.id,
    );
    setPersonModalOpen(false);
  };

  const openNewItem = () => {
    setEditingItem(null);
    setDirection('debit');
    setAmountRaw('');
    setDescription('');
    setOccurredOn('');
    setInstallmentsRaw('');
    setItemError(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: FinanceSettlementItem) => {
    setEditingItem(item);
    setDirection(item.direction);
    setAmountRaw(String(item.amount).replace('.', ','));
    setDescription(item.description);
    setOccurredOn(item.occurredOn ?? '');
    setInstallmentsRaw(
      item.installmentsRemaining != null
        ? String(item.installmentsRemaining)
        : '',
    );
    setItemError(null);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePerson) return;
    setItemError(null);

    const amount = parseCurrencyInput(amountRaw);
    if (amount === 'invalid' || amount == null || amount <= 0) {
      setItemError('Informe um valor válido maior que zero.');
      return;
    }
    if (!description.trim()) {
      setItemError('Descreva o lançamento.');
      return;
    }

    let installmentsRemaining: number | null = null;
    if (installmentsRaw.trim()) {
      const parsed = Math.round(Number(installmentsRaw));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 120) {
        setItemError('Informe um número de parcelas restantes entre 1 e 120.');
        return;
      }
      installmentsRemaining = parsed;
    }

    await onSaveItem(
      {
        personId: activePerson.id,
        month: monthKey,
        direction,
        amount,
        description: description.trim(),
        occurredOn: occurredOn || undefined,
        installmentsRemaining,
        installmentsTotal:
          editingItem?.installmentsTotal ?? installmentsRemaining,
      },
      editingItem?.id,
    );
    setItemModalOpen(false);
  };

  const handleCopyShareText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback when clipboard API is restricted
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: activePerson ? `Acertos ${activePerson.name}` : 'Acertos',
          text: shareText,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    await handleCopyShareText();
  };

  const isSettled = activePerson
    ? Boolean(settledByPersonId[activePerson.id])
    : false;

  return (
    <div className="space-y-4">
      {/* Person selector strip */}
      <div className="flex flex-wrap items-center gap-2">
        {people.map((person) => {
          const selected = person.id === activePerson?.id;
          const personDone = Boolean(settledByPersonId[person.id]);
          return (
            <button
              key={person.id}
              type="button"
              id={`settlement-person-${person.id}`}
              aria-pressed={selected}
              onClick={() => setSelectedPersonId(person.id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border cursor-pointer',
                selected
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                  : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
              )}
            >
              <span>{person.name}</span>
              {personDone ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}

        <Button
          variant="secondary"
          size="sm"
          id="settlement-add-person-btn"
          onClick={openNewPerson}
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>Nova pessoa</span>
        </Button>
      </div>

      {!activePerson || !summary ? (
        <EmptyState
          icon={Users}
          accent="amber"
          title="Nenhuma pessoa de acerto cadastrada"
          description="Cadastre pessoas (ex.: Pai e Mãe, Irmã) para anotar créditos, débitos, parcelas que rolam automaticamente e enviar o resumo no dia do acerto."
          action={
            <Button onClick={openNewPerson}>
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Cadastrar primeira pessoa</span>
            </Button>
          }
        />
      ) : (
        <>
          {/* Person Summary Header */}
          <Card className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    {activePerson.name}
                  </h2>
                  <Badge>{formatSettlementDayWindow(activePerson)}</Badge>
                  {isSettled ? <Badge tone="emerald">Acertado no mês</Badge> : null}
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Saldo líquido do mês:{' '}
                  <strong
                    className={cn(
                      'font-tabular text-base',
                      summary.netBalance > 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : summary.netBalance < 0
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-[var(--text-primary)]',
                    )}
                  >
                    {formatSignedCurrencyBrl(summary.netBalance)}
                  </strong>
                  {summary.netBalance > 0
                    ? ' (a receber)'
                    : summary.netBalance < 0
                      ? ' (a pagar)'
                      : ' (quitado)'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={isSettled ? 'secondary' : 'ghost'}
                  size="sm"
                  id="settlement-toggle-settled-btn"
                  onClick={() => onTogglePersonSettled(activePerson.id)}
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>{isSettled ? 'Acertado' : 'Marcar acertado'}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  id="settlement-share-btn"
                  onClick={() => {
                    setCopied(false);
                    setShareOpen(true);
                  }}
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span>Enviar</span>
                </Button>
                <button
                  type="button"
                  aria-label={`Editar ${activePerson.name}`}
                  onClick={() => openEditPerson(activePerson)}
                  className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
                <Button size="sm" id="settlement-add-item-btn" onClick={openNewItem}>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Lançamento</span>
                </Button>
              </div>
            </div>

            {summary.allowance !== 0 ? (
              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-sm">
                <span className="text-[var(--text-secondary)]">
                  Fixo mensal ({activePerson.allowanceLabel || 'auxílio'})
                </span>
                <span className="font-semibold font-tabular text-emerald-700 dark:text-emerald-300">
                  {formatSignedCurrencyBrl(summary.allowance)}
                </span>
              </div>
            ) : null}
          </Card>

          {/* Items list */}
          {personItems.length === 0 ? (
            <Card className="py-10 text-center space-y-2.5">
              <p className="text-sm text-[var(--text-secondary)]">
                Nenhum lançamento para {activePerson.name} neste mês.
              </p>
              <Button variant="secondary" size="sm" onClick={openNewItem}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Adicionar lançamento</span>
              </Button>
            </Card>
          ) : (
            <Card className="p-0 overflow-hidden divide-y divide-[var(--border-subtle)]">
              {personItems.map((item) => {
                const isDeleting = pendingDeleteItemId === item.id;
                const isCredit = item.direction === 'credit';
                return (
                  <div
                    key={item.id}
                    className="px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.description}
                        </span>
                        {item.installmentsRemaining &&
                        item.installmentsRemaining > 0 ? (
                          <Badge tone="sky">
                            <Layers className="w-3 h-3" aria-hidden="true" />
                            x{item.installmentsRemaining}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        {item.occurredOn ? (
                          <span className="font-tabular">
                            {item.occurredOn.split('-').reverse().join('/')}
                          </span>
                        ) : null}
                        {item.installmentsRemaining &&
                        item.installmentsRemaining > 1 ? (
                          <span>
                            Rola para o próximo mês como x
                            {item.installmentsRemaining - 1}
                          </span>
                        ) : item.installmentsRemaining === 1 ? (
                          <span>Última parcela</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          'text-sm sm:text-base font-semibold font-tabular',
                          isCredit
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300',
                        )}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrencyBrl(item.amount)}
                      </span>

                      {isDeleting ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={async () => {
                              await onDeleteItem(item.id);
                              setPendingDeleteItemId(null);
                            }}
                          >
                            Excluir
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPendingDeleteItemId(null)}
                          >
                            Não
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center">
                          <button
                            type="button"
                            aria-label={`Editar ${item.description}`}
                            onClick={() => openEditItem(item)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir ${item.description}`}
                            onClick={() => setPendingDeleteItemId(item.id)}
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

      {/* Person Modal */}
      {personModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="person-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPersonModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 id="person-form-title" className="text-base font-semibold">
                {editingPerson ? 'Editar pessoa' : 'Nova pessoa de acerto'}
              </h2>
              <button
                type="button"
                aria-label="Fechar formulário"
                onClick={() => setPersonModalOpen(false)}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              id="person-form"
              onSubmit={handleSavePerson}
              className="px-5 py-5 space-y-4"
            >
              {personError ? (
                <div
                  role="alert"
                  className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)]"
                >
                  {personError}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="person-name"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nome (ex.: Pai e Mãe, Irmã)
                </label>
                <input
                  id="person-name"
                  type="text"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="person-day-min"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Acerto do dia
                  </label>
                  <input
                    id="person-day-min"
                    type="number"
                    min={1}
                    max={31}
                    value={dayMin}
                    onChange={(e) => setDayMin(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="person-day-max"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Até o dia
                  </label>
                  <input
                    id="person-day-max"
                    type="number"
                    min={1}
                    max={31}
                    value={dayMax}
                    onChange={(e) => setDayMax(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="person-allowance"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Auxílio fixo (opcional, R$)
                  </label>
                  <input
                    id="person-allowance"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex.: 500,00"
                    value={allowanceRaw}
                    onChange={(e) => setAllowanceRaw(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="person-allowance-label"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Rótulo do fixo
                  </label>
                  <input
                    id="person-allowance-label"
                    type="text"
                    placeholder="auxílio"
                    value={allowanceLabel}
                    onChange={(e) => setAllowanceLabel(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </form>

            <div className="px-5 py-4 safe-bottom border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div>
                {editingPerson ? (
                  confirmDeletePerson ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await onDeletePerson(editingPerson.id);
                        setPersonModalOpen(false);
                      }}
                    >
                      Confirmar exclusão
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDeletePerson(true)}
                    >
                      Remover pessoa
                    </Button>
                  )
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setPersonModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" form="person-form" id="person-save-btn">
                  Salvar
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Item Modal */}
      {itemModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settlement-item-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setItemModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 id="settlement-item-title" className="text-base font-semibold">
                {editingItem ? 'Editar lançamento' : 'Novo lançamento'}
              </h2>
              <button
                type="button"
                aria-label="Fechar formulário"
                onClick={() => setItemModalOpen(false)}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              id="settlement-item-form"
              onSubmit={handleSaveItem}
              className="px-5 py-5 space-y-4"
            >
              {itemError ? (
                <div
                  role="alert"
                  className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)]"
                >
                  {itemError}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  id="item-dir-debit"
                  aria-pressed={direction === 'debit'}
                  onClick={() => setDirection('debit')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-sm font-medium cursor-pointer',
                    direction === 'debit'
                      ? 'bg-rose-50 border-rose-400 text-rose-800 dark:bg-rose-950/60 dark:border-rose-700 dark:text-rose-200'
                      : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  - Débito (devo)
                </button>
                <button
                  type="button"
                  id="item-dir-credit"
                  aria-pressed={direction === 'credit'}
                  onClick={() => setDirection('credit')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-sm font-medium cursor-pointer',
                    direction === 'credit'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-200'
                      : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  + Crédito (recebo)
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="settlement-amount"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Valor da parcela / item (R$)
                  </label>
                  <input
                    id="settlement-amount"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="Ex.: 56,96"
                    value={amountRaw}
                    onChange={(e) => setAmountRaw(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="settlement-installments"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Parcelas restantes (opcional)
                  </label>
                  <input
                    id="settlement-installments"
                    type="number"
                    min={1}
                    max={120}
                    placeholder="Ex.: 3 (para x3)"
                    value={installmentsRaw}
                    onChange={(e) => setInstallmentsRaw(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settlement-description"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Descrição
                </label>
                <input
                  id="settlement-description"
                  type="text"
                  required
                  placeholder="Ex.: Compras supermercado"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settlement-date"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Data da compra (opcional)
                </label>
                <input
                  id="settlement-date"
                  type="date"
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                  className={cn(INPUT_CLASS, 'font-tabular')}
                />
              </div>
            </form>

            <div className="px-5 py-4 safe-bottom border-t border-[var(--border-subtle)] flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setItemModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                form="settlement-item-form"
                id="settlement-item-save-btn"
              >
                Salvar lançamento
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Share Preview Modal */}
      {shareOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 id="share-modal-title" className="text-base font-semibold">
                Resumo para enviar
              </h2>
              <button
                type="button"
                aria-label="Fechar prévia"
                onClick={() => setShareOpen(false)}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <pre
                id="settlement-share-preview"
                className="whitespace-pre-wrap rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-4 text-xs sm:text-sm font-tabular text-[var(--text-primary)] max-h-72 overflow-y-auto"
              >
                {shareText}
              </pre>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant="secondary"
                  id="settlement-copy-btn"
                  onClick={handleCopyShareText}
                >
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>{copied ? 'Copiado!' : 'Copiar texto'}</span>
                </Button>
                <Button id="settlement-native-share-btn" onClick={handleNativeShare}>
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span>Compartilhar</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
