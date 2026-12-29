import { useMemo, useState, type FormEvent } from 'react';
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
import { Modal } from '@/components/ui/Modal';
import { shareSummaryText } from '@/core/platform/share';
import {
  formatCurrencyBrl,
  formatIsoToDayMonth,
  parseCurrencyInput,
  parseShortDayMonth,
  parseSignedAmountInput,
} from '../utils';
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
  // null = show all people stacked open; string = highlight/filter only selected person
  const [focusedPersonId, setFocusedPersonId] = useState<string | null>(null);

  // Person modal state
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] =
    useState<FinanceSettlementPerson | null>(null);
  const [personName, setPersonName] = useState('');
  const [dayMin, setDayMin] = useState('1');
  const [dayMax, setDayMax] = useState('5');
  const [hasAllowance, setHasAllowance] = useState(false);
  const [allowanceRaw, setAllowanceRaw] = useState('');
  const [allowanceLabel, setAllowanceLabel] = useState('auxílio');
  const [personSnapshot, setPersonSnapshot] = useState('');
  const [personError, setPersonError] = useState<string | null>(null);
  const [confirmDeletePerson, setConfirmDeletePerson] = useState(false);

  // Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemTargetPerson, setItemTargetPerson] =
    useState<FinanceSettlementPerson | null>(null);
  const [editingItem, setEditingItem] = useState<FinanceSettlementItem | null>(
    null,
  );
  const [direction, setDirection] = useState<SettlementDirection>('debit');
  const [amountRaw, setAmountRaw] = useState('');
  const [description, setDescription] = useState('');
  const [occurredOnRaw, setOccurredOnRaw] = useState('');
  const [installmentsRaw, setInstallmentsRaw] = useState('');
  const [itemSnapshot, setItemSnapshot] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const [pendingDeleteItemId, setPendingDeleteItemId] = useState<string | null>(
    null,
  );

  // Share modal state
  const [sharePerson, setSharePerson] =
    useState<FinanceSettlementPerson | null>(null);
  const [copied, setCopied] = useState(false);

  const visiblePeople = useMemo(() => {
    if (
      focusedPersonId &&
      people.some((p) => p.id === focusedPersonId)
    ) {
      return people.filter((p) => p.id === focusedPersonId);
    }
    return people;
  }, [people, focusedPersonId]);

  const shareText = useMemo(() => {
    if (!sharePerson) return '';
    const personItems = items.filter((i) => i.personId === sharePerson.id);
    return formatSettlementShareText(sharePerson, monthKey, personItems);
  }, [sharePerson, monthKey, items]);

  const isPersonDirty =
    personModalOpen &&
    personSnapshot !== '' &&
    JSON.stringify({
      personName,
      dayMin,
      dayMax,
      hasAllowance,
      allowanceRaw,
      allowanceLabel,
    }) !== personSnapshot;

  const isItemDirty =
    itemModalOpen &&
    itemSnapshot !== '' &&
    JSON.stringify({
      direction,
      amountRaw,
      description,
      occurredOnRaw,
      installmentsRaw,
    }) !== itemSnapshot;

  const openNewPerson = () => {
    setEditingPerson(null);
    setPersonName('');
    setDayMin('1');
    setDayMax('5');
    setHasAllowance(false);
    setAllowanceRaw('');
    setAllowanceLabel('auxílio');
    setPersonError(null);
    setConfirmDeletePerson(false);
    setPersonSnapshot(
      JSON.stringify({
        personName: '',
        dayMin: '1',
        dayMax: '5',
        hasAllowance: false,
        allowanceRaw: '',
        allowanceLabel: 'auxílio',
      }),
    );
    setPersonModalOpen(true);
  };

  const openEditPerson = (person: FinanceSettlementPerson) => {
    const nextMin = String(person.settlementDayMin);
    const nextMax = String(person.settlementDayMax);
    const nextHas =
      person.hasAllowance ??
      (person.allowanceAmount != null && person.allowanceAmount !== 0);
    const nextAmt =
      person.allowanceAmount != null
        ? String(person.allowanceAmount).replace('.', ',')
        : '';
    const nextLabel = person.allowanceLabel ?? 'auxílio';

    setEditingPerson(person);
    setPersonName(person.name);
    setDayMin(nextMin);
    setDayMax(nextMax);
    setHasAllowance(nextHas);
    setAllowanceRaw(nextAmt);
    setAllowanceLabel(nextLabel);
    setPersonError(null);
    setConfirmDeletePerson(false);
    setPersonSnapshot(
      JSON.stringify({
        personName: person.name,
        dayMin: nextMin,
        dayMax: nextMax,
        hasAllowance: nextHas,
        allowanceRaw: nextAmt,
        allowanceLabel: nextLabel,
      }),
    );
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

    let allowanceAmount: number | null = null;
    if (hasAllowance && allowanceRaw.trim()) {
      const parsed = parseCurrencyInput(allowanceRaw);
      if (parsed === 'invalid') {
        setPersonError('Informe um valor válido para o auxílio.');
        return;
      }
      allowanceAmount = parsed;
    }

    await onSavePerson(
      {
        name: personName.trim(),
        settlementDayMin: min,
        settlementDayMax: max,
        hasAllowance,
        allowanceAmount,
        allowanceLabel: allowanceLabel.trim() || 'auxílio',
      },
      editingPerson?.id,
    );
    setPersonModalOpen(false);
  };

  const openNewItem = (person: FinanceSettlementPerson) => {
    setItemTargetPerson(person);
    setEditingItem(null);
    setDirection('debit');
    setAmountRaw('');
    setDescription('');
    setOccurredOnRaw('');
    setInstallmentsRaw('');
    setItemError(null);
    setItemSnapshot(
      JSON.stringify({
        direction: 'debit',
        amountRaw: '',
        description: '',
        occurredOnRaw: '',
        installmentsRaw: '',
      }),
    );
    setItemModalOpen(true);
  };

  const openEditItem = (
    person: FinanceSettlementPerson,
    item: FinanceSettlementItem,
  ) => {
    const nextAmt = String(item.amount).replace('.', ',');
    const nextDate = formatIsoToDayMonth(item.occurredOn);
    const nextInst =
      item.installmentsRemaining != null
        ? String(item.installmentsRemaining)
        : '';

    setItemTargetPerson(person);
    setEditingItem(item);
    setDirection(item.direction);
    setAmountRaw(nextAmt);
    setDescription(item.description);
    setOccurredOnRaw(nextDate);
    setInstallmentsRaw(nextInst);
    setItemError(null);
    setItemSnapshot(
      JSON.stringify({
        direction: item.direction,
        amountRaw: nextAmt,
        description: item.description,
        occurredOnRaw: nextDate,
        installmentsRaw: nextInst,
      }),
    );
    setItemModalOpen(true);
  };

  const handleAmountChange = (value: string) => {
    setAmountRaw(value);
    const trimmed = value.trim();
    if (trimmed.startsWith('-')) {
      setDirection('debit');
    } else if (trimmed.startsWith('+')) {
      setDirection('credit');
    }
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemTargetPerson) return;
    setItemError(null);

    const parsedAmount = parseSignedAmountInput(amountRaw);
    if (
      parsedAmount.amount === 'invalid' ||
      parsedAmount.amount == null ||
      parsedAmount.amount <= 0
    ) {
      setItemError('Informe um valor válido maior que zero.');
      return;
    }
    const effectiveDirection: SettlementDirection =
      parsedAmount.sign ?? direction;

    if (!description.trim()) {
      setItemError('Descreva o lançamento.');
      return;
    }

    let occurredOn: string | undefined;
    if (occurredOnRaw.trim()) {
      const parsedDate = parseShortDayMonth(occurredOnRaw, monthKey);
      if (parsedDate === 'invalid') {
        setItemError('Informe a data no formato DD/MM (ex.: 15/12).');
        return;
      }
      occurredOn = parsedDate ?? undefined;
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
        personId: itemTargetPerson.id,
        month: monthKey,
        direction: effectiveDirection,
        amount: parsedAmount.amount,
        description: description.trim(),
        occurredOn,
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
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    const outcome = await shareSummaryText({
      title: sharePerson ? `Acertos ${sharePerson.name}` : 'Acertos',
      text: shareText,
    });
    if (outcome === 'clipboard') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const selectedYear = monthKey.split('-')[0];

  return (
    <div className="space-y-4">
      {/* Top filter chips — click a name to highlight only that person */}
      <div className="flex flex-wrap items-center gap-2">
        {people.length > 1 ? (
          <button
            type="button"
            id="settlement-person-all"
            aria-pressed={focusedPersonId === null}
            onClick={() => setFocusedPersonId(null)}
            className={cn(
              'px-3 py-1.5 rounded-xl text-sm font-medium border cursor-pointer',
              focusedPersonId === null
                ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
            )}
          >
            Todos ({people.length})
          </button>
        ) : null}

        {people.map((person) => {
          const selected = focusedPersonId === person.id;
          const personDone = Boolean(settledByPersonId[person.id]);
          return (
            <button
              key={person.id}
              type="button"
              id={`settlement-person-${person.id}`}
              aria-pressed={selected}
              onClick={() =>
                setFocusedPersonId((prev) => (prev === person.id ? null : person.id))
              }
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium border cursor-pointer',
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

      {people.length === 0 ? (
        <EmptyState
          icon={Users}
          accent="amber"
          title="Nenhuma pessoa de acerto cadastrada"
          description="Cadastre pessoas ou grupos para acompanhar créditos, débitos, parcelas que rolam automaticamente e enviar o resumo no dia do acerto."
          action={
            <Button onClick={openNewPerson}>
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Cadastrar primeira pessoa</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {visiblePeople.map((person) => {
            const personItems = items.filter((item) => item.personId === person.id);
            const summary = computeSettlementSummary(person, personItems);
            const isSettled = Boolean(settledByPersonId[person.id]);

            return (
              <section key={person.id} className="space-y-2.5">
                <Card className="space-y-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                          {person.name}
                        </h2>
                        <Badge>{formatSettlementDayWindow(person)}</Badge>
                        {isSettled ? (
                          <Badge tone="emerald">Acertado no mês</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">
                        {summary.allowancePending ? 'Saldo parcial: ' : 'Saldo líquido do mês: '}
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
                        {summary.allowancePending
                          ? ` (+ X ${person.allowanceLabel || 'auxílio'})`
                          : summary.netBalance > 0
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
                        id={`settlement-toggle-settled-${person.id}`}
                        onClick={() => onTogglePersonSettled(person.id)}
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>{isSettled ? 'Acertado' : 'Marcar acertado'}</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        id={`settlement-share-${person.id}`}
                        onClick={() => {
                          setCopied(false);
                          setSharePerson(person);
                        }}
                      >
                        <Share2 className="w-4 h-4" aria-hidden="true" />
                        <span>Enviar</span>
                      </Button>
                      <button
                        type="button"
                        aria-label={`Editar ${person.name}`}
                        onClick={() => openEditPerson(person)}
                        className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <Button
                        size="sm"
                        id={`settlement-add-item-${person.id}`}
                        onClick={() => openNewItem(person)}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Lançamento</span>
                      </Button>
                    </div>
                  </div>

                  {summary.allowancePending ? (
                    <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-sm">
                      <span className="text-[var(--text-secondary)]">
                        Fixo mensal ({person.allowanceLabel || 'auxílio'})
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditPerson(person)}
                        className="inline-flex items-center gap-1.5 font-semibold font-tabular text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                        title="Toque para informar o valor do mês"
                      >
                        <span>X</span>
                        <span className="text-[11px] font-normal text-[var(--text-muted)]">
                          (definir valor)
                        </span>
                      </button>
                    </div>
                  ) : summary.allowance !== 0 ? (
                    <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-sm">
                      <span className="text-[var(--text-secondary)]">
                        Fixo mensal ({person.allowanceLabel || 'auxílio'})
                      </span>
                      <span className="font-semibold font-tabular text-emerald-700 dark:text-emerald-300">
                        {formatSignedCurrencyBrl(summary.allowance)}
                      </span>
                    </div>
                  ) : null}

                  {/* Items list inside the person's card */}
                  {personItems.length === 0 ? (
                    <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <span>Nenhum lançamento para {person.name} neste mês.</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openNewItem(person)}
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Adicionar</span>
                      </Button>
                    </div>
                  ) : (
                    <div className="-mx-5 -mb-5 mt-1 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                      {personItems.map((item) => {
                        const isDeleting = pendingDeleteItemId === item.id;
                        const isCredit = item.direction === 'credit';
                        return (
                          <div
                            key={item.id}
                            className="px-5 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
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
                                    {formatIsoToDayMonth(item.occurredOn)}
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
                                    onClick={() => openEditItem(person, item)}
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
                    </div>
                  )}
                </Card>
              </section>
            );
          })}
        </div>
      )}

      {/* Person Modal */}
      <Modal
        open={personModalOpen}
        onClose={() => setPersonModalOpen(false)}
        title={editingPerson ? 'Editar pessoa' : 'Nova pessoa de acerto'}
        titleId="person-form-title"
        isDirty={isPersonDirty}
        bodyClassName="px-5 py-5"
        footer={
          <div className="flex items-center justify-between gap-2">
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
        }
      >
        <form id="person-form" onSubmit={handleSavePerson} className="space-y-4">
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
              Nome da pessoa ou grupo
            </label>
            <input
              id="person-name"
              type="text"
              required
              placeholder="Ex.: Pessoa A"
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

          <label className="flex items-start gap-2.5 rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              id="person-has-allowance"
              type="checkbox"
              checked={hasAllowance}
              onChange={(e) => setHasAllowance(e.target.checked)}
              className="mt-0.5 accent-[var(--accent-primary)]"
            />
            <span>
              <strong className="text-[var(--text-primary)] font-medium">
                Possui auxílio fixo mensal
              </strong>{' '}
              — se deixar o valor vazio, aparece um <strong>X</strong> na tela até você preencher.
            </span>
          </label>

          {hasAllowance ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="person-allowance"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Valor do auxílio (opcional, R$)
                </label>
                <input
                  id="person-allowance"
                  type="text"
                  inputMode="decimal"
                  placeholder="Deixe vazio p/ X"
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
          ) : null}
        </form>
      </Modal>

      {/* Item Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={
          editingItem
            ? `Editar lançamento — ${itemTargetPerson?.name ?? ''}`
            : `Novo lançamento — ${itemTargetPerson?.name ?? ''}`
        }
        subtitle="Digite - ou + antes do valor para definir débito ou crédito automaticamente."
        titleId="settlement-item-title"
        isDirty={isItemDirty}
        bodyClassName="px-5 py-5"
        footer={
          <div className="flex justify-end gap-2">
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
        }
      >
        <form
          id="settlement-item-form"
          onSubmit={handleSaveItem}
          className="space-y-4"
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
              onClick={() => {
                setDirection('debit');
                setAmountRaw((prev) => prev.replace(/^\s*[+-]\s*/, ''));
              }}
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
              onClick={() => {
                setDirection('credit');
                setAmountRaw((prev) => prev.replace(/^\s*[+-]\s*/, ''));
              }}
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
                Valor (R$, aceita - ou +)
              </label>
              <input
                id="settlement-amount"
                type="text"
                inputMode="text"
                required
                placeholder="Ex.: -50,00 ou +50,00"
                value={amountRaw}
                onChange={(e) => handleAmountChange(e.target.value)}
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
              placeholder="Ex.: Descrição do lançamento"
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
              Data (DD/MM, opcional — ano {selectedYear} automático)
            </label>
            <input
              id="settlement-date"
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 15/12"
              value={occurredOnRaw}
              onChange={(e) => setOccurredOnRaw(e.target.value)}
              className={cn(INPUT_CLASS, 'font-tabular')}
            />
          </div>
        </form>
      </Modal>

      {/* Share Preview Modal */}
      <Modal
        open={Boolean(sharePerson)}
        onClose={() => setSharePerson(null)}
        title="Resumo para enviar"
        titleId="share-modal-title"
        bodyClassName="p-5"
        footer={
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
        }
      >
        <pre
          id="settlement-share-preview"
          className="whitespace-pre-wrap rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-4 text-xs sm:text-sm font-tabular text-[var(--text-primary)] max-h-72 overflow-y-auto"
        >
          {shareText}
        </pre>
      </Modal>
    </div>
  );
}
