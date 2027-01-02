import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  HeartPulse,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  cn,
} from '@/components/ui/primitives';
import {
  existingHealthDatesSet,
  parseHealthText,
  type ParsedHealthEntry,
  type WeeklyAnchorMode,
} from '@/core/import/healthParser';
import {
  expenseDedupeKey,
  investmentDedupeKey,
  parseFinanceText,
  settlementItemDedupeKey,
  type FinanceImportSection,
  type FinanceParseResult,
} from '@/core/import/financeParser';
import {
  BACKUP_DOMAIN_STORES,
  exportFullBackupJson,
  restoreFullBackupJson,
  STORE_LABELS_PT,
  validateBackupJson,
  type BackupRestoreMode,
  type ControleBackupPayload,
} from '@/core/import/backup';
import { healthRepository } from '@/modules/health/repository';
import {
  formatSleepDuration,
  getTodayIsoDate,
  MEAL_LABELS,
} from '@/modules/health/utils';
import { financeRepository } from '@/modules/finance/repository';
import {
  investmentsRepository,
  settlementsRepository,
} from '@/modules/finance/settlementsRepository';
import {
  formatCurrencyBrl,
  formatCurrencyByCode,
  formatIsoToDayMonth,
  FREQUENCY_LABELS,
  getCurrentMonthKey,
  parseShortDayMonth,
} from '@/modules/finance/utils';
import { usePreferencesOptional } from '@/core/preferences/PreferencesContext';
import type { DomainStoreName, InvestmentCurrency } from '@/core/types/entities';

type DataTab = 'health' | 'finance' | 'backup';

const INPUT_CLASS =
  'rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none';

const FINANCE_SECTIONS: Array<{
  id: FinanceImportSection;
  label: string;
  description: string;
  placeholder: string;
  targetRoute: string;
}> = [
  {
    id: 'expenses',
    label: 'Gastos',
    description:
      'Cole um gasto por linha com valor e categoria (com ou sem hífen e observação entre parênteses).',
    placeholder:
      '45,90 - Alimentação\n22,50 Transporte\n120 - Saúde (consulta)\n85,00 - Mercado (compra semanal)',
    targetRoute: '/financeiro?tab=expenses',
  },
  {
    id: 'recurring',
    label: 'Recorrentes',
    description:
      'Cole suas assinaturas e planos com nome, valor e periodicidade (Mensal, Trimestral ou Anual).',
    placeholder:
      'Streaming - 39,90 (Mensal - dia 10)\nAcademia - 99,00 (Mensal)\nSeguro anual - 600,00 (Anual - 15/03)',
    targetRoute: '/financeiro?tab=expenses',
  },
  {
    id: 'settlements',
    label: 'Acertos',
    description:
      'Use + para crédito e - para débito, data opcional (dd/mm) e parcelas xN. Você pode incluir o cabeçalho "Acertos Nome" ou informar a pessoa abaixo.',
    placeholder:
      'Acertos Pessoa Exemplo\n+ x auxílio\n-50,00 Compra compartilhada (12/12) x3\n+25,00 Reembolso (18/12)',
    targetRoute: '/financeiro?tab=settlements',
  },
  {
    id: 'bills',
    label: 'Contas',
    description:
      'Cole uma conta fixa por linha com dia de vencimento opcional entre parênteses.',
    placeholder: 'Internet (10)\nEnergia (15)\nAluguel (05)',
    targetRoute: '/financeiro?tab=bills',
  },
  {
    id: 'investments',
    label: 'Investimentos',
    description:
      'Agrupe por tipo (Reserva, Investido, Fluxo de caixa, Outros). Use "X" para valor pendente, "(dd/mm)" para data de conferência e "US$"/"USD" para dólar.',
    placeholder:
      'Reserva\n10000,00 CDB Exemplo (05/12)\nInvestido\n2500,50 ETF Exemplo (05/12)\nUS$ 500,00 Ativo Internacional (05/12)',
    targetRoute: '/financeiro?tab=investments',
  },
];

function isFinanceSection(value: string | null): value is FinanceImportSection {
  return (
    value === 'expenses' ||
    value === 'recurring' ||
    value === 'settlements' ||
    value === 'bills' ||
    value === 'investments'
  );
}

function stripAccentsLower(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function DataCenterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const sectionParam = searchParams.get('section');

  const initialTab: DataTab =
    tabParam === 'health' || tabParam === 'finance' || tabParam === 'backup'
      ? tabParam
      : 'health';

  const [activeTab, setActiveTab] = useState<DataTab>(initialTab);
  const [financeSection, setFinanceSection] = useState<FinanceImportSection>(
    isFinanceSection(sectionParam) ? sectionParam : 'expenses',
  );

  useEffect(() => {
    if (
      tabParam === 'health' ||
      tabParam === 'finance' ||
      tabParam === 'backup'
    ) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    if (isFinanceSection(sectionParam)) {
      setFinanceSection(sectionParam);
    }
  }, [sectionParam]);

  const switchTab = (tab: DataTab) => {
    setActiveTab(tab);
    if (tab === 'finance') {
      setSearchParams({ tab, section: financeSection }, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  };

  const switchFinanceSection = (section: FinanceImportSection) => {
    setFinanceSection(section);
    setFinancePreview(null);
    setFinanceStatus(null);
    setSearchParams({ tab: 'finance', section }, { replace: true });
  };

  /* ==================== Health Importer State ==================== */
  const [healthText, setHealthText] = useState('');
  const [healthRefYear, setHealthRefYear] = useState(
    String(new Date().getFullYear()),
  );
  const [weeklyAnchor, setWeeklyAnchor] = useState<WeeklyAnchorMode>('end');
  const [detectedWeeklyLines, setDetectedWeeklyLines] = useState(0);
  const [healthPreview, setHealthPreview] = useState<ParsedHealthEntry[] | null>(
    null,
  );
  const [healthWarnings, setHealthWarnings] = useState<string[]>([]);
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);

  const handleHealthFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setHealthText(text);
    setHealthPreview(null);
    setDetectedWeeklyLines(0);
    setHealthStatus(null);
  };

  const runHealthAnalysis = async (anchor: WeeklyAnchorMode) => {
    setHealthStatus(null);
    const existing = await healthRepository.listSortedDesc();
    const year = Number(healthRefYear) || new Date().getFullYear();
    const result = parseHealthText(healthText, {
      referenceYear: year,
      existingDates: existingHealthDatesSet(existing),
      weeklyAnchor: anchor,
    });
    setHealthPreview(result.entries);
    setHealthWarnings(result.warnings);
    setDetectedWeeklyLines(result.detectedWeeklyLines);
  };

  const handleAnalyzeHealth = async () => {
    await runHealthAnalysis(weeklyAnchor);
  };

  const handleWeeklyAnchorChange = async (anchor: WeeklyAnchorMode) => {
    setWeeklyAnchor(anchor);
    if (healthText.trim() && healthPreview) {
      await runHealthAnalysis(anchor);
    }
  };

  const updateHealthRow = (
    tempId: string,
    patch: Partial<ParsedHealthEntry>,
  ) => {
    setHealthPreview((prev) =>
      prev
        ? prev.map((row) =>
            row.tempId === tempId ? { ...row, ...patch } : row,
          )
        : null,
    );
  };

  const handleImportHealth = async () => {
    if (!healthPreview) return;
    const selected = healthPreview.filter((row) => row.selected);
    if (selected.length === 0) return;

    setHealthBusy(true);
    try {
      for (const row of selected) {
        await healthRepository.save({
          date: row.date,
          weightKg: row.weightKg,
          weightNote: row.weightNote,
          sleepStart: row.sleepStart,
          sleepEnd: row.sleepEnd,
          sleepNote: row.sleepNote,
          meals: row.meals,
          exercise: row.exercise,
        });
      }
      setHealthStatus(
        `${selected.length} ${selected.length === 1 ? 'registro importado' : 'registros importados'} com sucesso para Saúde.`,
      );
      setHealthPreview(null);
      setDetectedWeeklyLines(0);
      setHealthText('');
    } finally {
      setHealthBusy(false);
    }
  };

  /* ==================== Finance Importer State (per section) ==================== */
  const [financeTexts, setFinanceTexts] = useState<
    Record<FinanceImportSection, string>
  >({
    expenses: '',
    recurring: '',
    settlements: '',
    bills: '',
    investments: '',
  });
  const prefsCtx = usePreferencesOptional();
  const financeCycleStartDay = prefsCtx?.preferences.financeCycleStartDay ?? 1;
  const [settlementDefaultPerson, setSettlementDefaultPerson] = useState('');
  const [financeTargetMonth, setFinanceTargetMonth] = useState(() =>
    getCurrentMonthKey(new Date(), financeCycleStartDay),
  );
  const [financePreview, setFinancePreview] =
    useState<FinanceParseResult | null>(null);
  const [financeStatus, setFinanceStatus] = useState<string | null>(null);
  const [financeBusy, setFinanceBusy] = useState(false);

  const activeFinanceMeta =
    FINANCE_SECTIONS.find((s) => s.id === financeSection) ?? FINANCE_SECTIONS[0];
  const currentFinanceText = financeTexts[financeSection];

  const setCurrentFinanceText = (value: string) => {
    setFinanceTexts((prev) => ({ ...prev, [financeSection]: value }));
  };

  const handleFinanceFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCurrentFinanceText(text);
    setFinancePreview(null);
    setFinanceStatus(null);
  };

  const handleAnalyzeFinance = async () => {
    setFinanceStatus(null);
    const [allExp, bills, recurring, people, sItems, snapshots] =
      await Promise.all([
        financeRepository.listAllExpenses(),
        financeRepository.listBills(),
        financeRepository.listRecurring(),
        settlementsRepository.listPeople(),
        settlementsRepository.listItemsForMonthWithRollover(financeTargetMonth),
        investmentsRepository.listSnapshotsDesc(),
      ]);

    const personNameById = new Map(people.map((p) => [p.id, p.name]));
    const expenseKeys = new Set(
      allExp.map((e) => expenseDedupeKey(e.month, e.amount, e.category, e.note)),
    );
    const billNames = new Set(bills.map((b) => stripAccentsLower(b.name)));
    const recurringNames = new Set(
      recurring.map((r) => stripAccentsLower(r.name)),
    );
    const settlementItemKeys = new Set(
      sItems.map((i) =>
        settlementItemDedupeKey(
          personNameById.get(i.personId) ?? '',
          i.month,
          i.direction,
          i.amount,
          i.description,
        ),
      ),
    );
    const investmentKeys = new Set<string>();
    for (const snap of snapshots) {
      for (const entry of snap.entries) {
        investmentKeys.add(
          investmentDedupeKey(snap.month, entry.group, entry.asset),
        );
      }
    }

    const parsed = parseFinanceText(currentFinanceText, {
      targetMonth: financeTargetMonth,
      defaultSection: financeSection,
      defaultSettlementPersonName: settlementDefaultPerson.trim() || undefined,
      dedupe: {
        expenseKeys,
        billNames,
        recurringNames,
        settlementItemKeys,
        investmentKeys,
      },
    });
    setFinancePreview(parsed);
  };

  const totalFinanceSelected = useMemo(() => {
    if (!financePreview) return 0;
    const settlementItemsSelected = financePreview.settlements.reduce(
      (sum, p) => sum + p.items.filter((i) => i.selected).length,
      0,
    );
    return (
      settlementItemsSelected +
      financePreview.expenses.filter((e) => e.selected).length +
      financePreview.bills.filter((b) => b.selected).length +
      financePreview.recurring.filter((r) => r.selected).length +
      financePreview.investments.filter((i) => i.selected).length
    );
  }, [financePreview]);

  const handleImportFinance = async () => {
    if (!financePreview || totalFinanceSelected === 0) return;
    setFinanceBusy(true);
    try {
      let imported = 0;

      // 1. Settlements
      const existingPeople = await settlementsRepository.listPeople();
      const peopleByNorm = new Map(
        existingPeople.map((p) => [stripAccentsLower(p.name), p]),
      );

      for (const block of financePreview.settlements) {
        const chosenItems = block.items.filter((i) => i.selected);
        const hasAllowance =
          block.allowanceNeedsValue || block.allowanceAmount != null;
        if (chosenItems.length === 0 && !hasAllowance) continue;

        let person = peopleByNorm.get(stripAccentsLower(block.name));
        if (!person) {
          person = await settlementsRepository.savePerson({
            name: block.name,
            settlementDayMin: 8,
            settlementDayMax: 10,
            hasAllowance,
            allowanceAmount: block.allowanceAmount,
            allowanceLabel: block.allowanceLabel,
          });
          peopleByNorm.set(stripAccentsLower(person.name), person);
        }

        for (const item of chosenItems) {
          await settlementsRepository.saveItem({
            personId: person.id,
            month: financeTargetMonth,
            direction: item.direction,
            amount: item.amount,
            description: item.description,
            occurredOn: item.occurredOn,
            installmentsRemaining: item.installmentsRemaining,
            installmentsTotal: item.installmentsRemaining,
          });
          imported += 1;
        }
      }

      // 2. Expenses
      for (const exp of financePreview.expenses.filter((e) => e.selected)) {
        await financeRepository.saveExpense({
          month: exp.month,
          amount: exp.amount,
          category: exp.category,
          note: exp.note,
        });
        imported += 1;
      }

      // 3. Bills
      for (const bill of financePreview.bills.filter((b) => b.selected)) {
        await financeRepository.saveBill({
          name: bill.name,
          dueDay: bill.dueDay,
        });
        imported += 1;
      }

      // 4. Recurring
      for (const rec of financePreview.recurring.filter((r) => r.selected)) {
        await financeRepository.saveRecurring({
          name: rec.name,
          amount: rec.amount,
          frequency: rec.frequency,
          billingDay: rec.billingDay,
          billingMonth: rec.billingMonth,
          isFixedMonthly: rec.isFixedMonthly,
        });
        imported += 1;
      }

      // 5. Investments
      for (const inv of financePreview.investments.filter((i) => i.selected)) {
        await investmentsRepository.upsertEntry(inv.month, {
          group: inv.group,
          asset: inv.asset,
          amount: inv.amount,
          currency: inv.currency,
          pendingValue: inv.needsAmount || undefined,
          recordedOn: inv.recordedOn,
        });
        imported += 1;
      }

      setFinanceStatus(
        `${imported} ${imported === 1 ? 'item importado' : 'itens importados'} com sucesso para Financeiro.`,
      );
      setFinancePreview(null);
      setCurrentFinanceText('');
    } finally {
      setFinanceBusy(false);
    }
  };

  /* ==================== JSON Backup State ==================== */
  const [backupPreview, setBackupPreview] = useState<{
    payload: ControleBackupPayload;
    counts: Record<DomainStoreName, number>;
    totalRecords: number;
  } | null>(null);
  const [backupMode, setBackupMode] = useState<BackupRestoreMode>('merge');
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const handleExportJson = async () => {
    setBackupError(null);
    const payload = await exportFullBackupJson();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `controle-backup-${getTodayIsoDate()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBackupStatus('Backup JSON exportado com sucesso.');
  };

  const handleBackupFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setBackupError(null);
    setBackupStatus(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = validateBackupJson(text);
    if (!result.ok) {
      setBackupPreview(null);
      setBackupError(result.error);
      return;
    }
    setBackupPreview({
      payload: result.payload,
      counts: result.counts,
      totalRecords: result.totalRecords,
    });
  };

  const handleRestoreBackup = async () => {
    if (!backupPreview) return;
    setBackupBusy(true);
    try {
      const res = await restoreFullBackupJson(backupPreview.payload, backupMode);
      const details: string[] = [];
      if (res.importedCount > 0) details.push(`${res.importedCount} novos`);
      if (res.updatedCount > 0) details.push(`${res.updatedCount} atualizados`);
      if (res.skippedCount > 0) {
        details.push(`${res.skippedCount} ignorados por já existirem`);
      }
      setBackupStatus(
        `Restauração concluída: ${res.importedCount + res.updatedCount} registros gravados${details.length > 0 ? ` (${details.join(', ')})` : ''}.`,
      );
      setBackupPreview(null);
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Importação e Backup"
        description="Importe seu histórico em texto com pré-visualização editável ou exporte uma cópia completa dos seus dados em JSON."
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Opções de importação e backup"
        className="inline-flex flex-wrap gap-1 rounded-xl p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
      >
        {(
          [
            ['health', 'Importar Saúde', HeartPulse],
            ['finance', 'Importar Financeiro', Wallet],
            ['backup', 'Backup JSON', FileJson],
          ] as const
        ).map(([id, label, Icon]) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`data-tab-${id}`}
              aria-selected={selected}
              onClick={() => switchTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
                selected
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB: HEALTH IMPORT ==================== */}
      {activeTab === 'health' ? (
        <div className="space-y-4">
          {healthStatus ? (
            <Card className="border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{healthStatus}</span>
              </div>
              <Link
                to="/saude"
                className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 underline"
              >
                Abrir módulo Saúde
              </Link>
            </Card>
          ) : null}

          <Card className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Importar histórico de Saúde (.txt)
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Aceita registros diários (peso, sono, refeições, múltiplos exercícios com vírgula, +, / ou &quot;e&quot;) e resumo semanal compacto (ex.: dd/mm - 75,0kg zero/caminhada/...).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="health-ref-year"
                  className="text-xs text-[var(--text-secondary)]"
                >
                  Ano base:
                </label>
                <input
                  id="health-ref-year"
                  type="number"
                  min={2000}
                  max={2100}
                  value={healthRefYear}
                  onChange={(e) => setHealthRefYear(e.target.value)}
                  className={cn(INPUT_CLASS, 'w-24 font-tabular')}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Carregar arquivo .txt</span>
                <input
                  id="health-import-file"
                  type="file"
                  accept=".txt,.md,text/plain"
                  onChange={handleHealthFileChange}
                  className="sr-only"
                />
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                ou cole o conteúdo abaixo
              </span>
            </div>

            <textarea
              id="health-import-textarea"
              rows={7}
              placeholder={
                'Formato diário:\n15/03\nPeso: 75,0kg\nSono: 23h-07h\nManhã: café e fruta\nAlmoço: refeição completa\nTarde: pulei\nNoite: refeição leve\nExercício: caminhada + alongamento\n\nFormato semanal compacto:\n22/03 - 74,5kg zero/caminhada/zero/corrida/natação/caminhada/descanso'
              }
              value={healthText}
              onChange={(e) => setHealthText(e.target.value)}
              className={cn(INPUT_CLASS, 'w-full font-tabular text-xs')}
            />

            <div className="flex justify-end">
              <Button
                id="health-analyze-btn"
                onClick={handleAnalyzeHealth}
                disabled={!healthText.trim()}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Analisar e pré-visualizar</span>
              </Button>
            </div>
          </Card>

          {detectedWeeklyLines > 0 ? (
            <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-sky-300/70 dark:border-sky-800/70 bg-sky-50/40 dark:bg-sky-950/20">
              <div>
                <p className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                  {detectedWeeklyLines}{' '}
                  {detectedWeeklyLines === 1
                    ? 'linha de resumo semanal detectada'
                    : 'linhas de resumo semanal detectadas'}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Escolha como alinhar os dias de exercício à data informada em cada linha.
                </p>
              </div>
              <div
                className="inline-flex rounded-xl p-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] self-start"
                role="group"
                aria-label="Alinhamento da semana"
              >
                <button
                  type="button"
                  id="health-weekly-anchor-end"
                  aria-pressed={weeklyAnchor === 'end'}
                  onClick={() => handleWeeklyAnchorChange('end')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer',
                    weeklyAnchor === 'end'
                      ? 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Semana termina na data
                </button>
                <button
                  type="button"
                  id="health-weekly-anchor-start"
                  aria-pressed={weeklyAnchor === 'start'}
                  onClick={() => handleWeeklyAnchorChange('start')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer',
                    weeklyAnchor === 'start'
                      ? 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Semana começa na data
                </button>
              </div>
            </Card>
          ) : null}

          {healthWarnings.length > 0 ? (
            <Card className="border-amber-300 dark:border-amber-800 space-y-1">
              {healthWarnings.map((w) => (
                <p
                  key={w}
                  className="text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{w}</span>
                </p>
              ))}
            </Card>
          ) : null}

          {healthPreview && healthPreview.length > 0 ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold">
                    Pré-visualização ({healthPreview.length} dias)
                  </h3>
                  <Badge tone="emerald">
                    {healthPreview.filter((r) => !r.isDuplicate).length} novos
                  </Badge>
                  {healthPreview.some((r) => r.isDuplicate) ? (
                    <Badge tone="amber">
                      {healthPreview.filter((r) => r.isDuplicate).length} duplicados
                    </Badge>
                  ) : null}
                </div>

                <Button
                  id="health-confirm-import-btn"
                  onClick={handleImportHealth}
                  disabled={
                    healthBusy ||
                    healthPreview.filter((r) => r.selected).length === 0
                  }
                >
                  {healthBusy
                    ? 'Importando...'
                    : `Importar ${healthPreview.filter((r) => r.selected).length} selecionados`}
                </Button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] max-h-[420px] overflow-y-auto">
                {healthPreview.map((row) => {
                  const skippedMeals = MEAL_LABELS.filter(
                    (m) => row.meals[m.key].skipped,
                  ).map((m) => m.label);

                  return (
                    <div
                      key={row.tempId}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar dia ${row.date}`}
                          checked={row.selected}
                          onChange={(e) =>
                            updateHealthRow(row.tempId, {
                              selected: e.target.checked,
                            })
                          }
                          className="mt-1 accent-[var(--accent-primary)]"
                        />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="date"
                              aria-label={`Data do registro ${row.tempId}`}
                              value={row.date}
                              onChange={(e) =>
                                updateHealthRow(row.tempId, {
                                  date: e.target.value,
                                })
                              }
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2 py-0.5 text-xs font-tabular"
                            />
                            {row.isDuplicate ? (
                              <Badge tone="amber">Já existe (desmarcado)</Badge>
                            ) : (
                              <Badge tone="emerald">Novo</Badge>
                            )}
                            {row.sleepMinutes ? (
                              <Badge tone="sky">
                                Sono {formatSleepDuration(row.sleepMinutes)}
                              </Badge>
                            ) : null}
                            {row.exercise.isRest ? (
                              <Badge>Descanso</Badge>
                            ) : row.exercise.activities.length > 0 ? (
                              row.exercise.activities.map((act, idx) => (
                                <Badge key={`${act}-${idx}`} tone="emerald">
                                  {act}
                                </Badge>
                              ))
                            ) : null}
                            {skippedMeals.length > 0 ? (
                              <Badge tone="amber">
                                Pulou: {skippedMeals.join(', ')}
                              </Badge>
                            ) : null}
                          </div>

                          {row.warnings.length > 0 ? (
                            <p className="text-xs text-amber-700 dark:text-amber-300">
                              {row.warnings.join(' · ')}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                        <span className="text-xs text-[var(--text-muted)]">
                          Peso (kg):
                        </span>
                        <input
                          type="number"
                          step="0.05"
                          aria-label={`Peso de ${row.date}`}
                          value={row.weightKg ?? ''}
                          onChange={(e) =>
                            updateHealthRow(row.tempId, {
                              weightKg: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                          className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2 py-1 text-xs font-tabular"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* ==================== TAB: FINANCE IMPORT (SEPARATED BY SECTION) ==================== */}
      {activeTab === 'finance' ? (
        <div className="space-y-4">
          {/* Sub-tabs matching Financeiro tabs */}
          <div
            role="tablist"
            aria-label="Seção do Financeiro para importar"
            className="flex flex-wrap gap-1.5 rounded-xl p-1 bg-[var(--surface-card)] border border-[var(--border-subtle)]"
          >
            {FINANCE_SECTIONS.map((sec) => {
              const active = financeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  id={`finance-import-section-${sec.id}`}
                  aria-selected={active}
                  onClick={() => switchFinanceSection(sec.id)}
                  className={cn(
                    'flex-1 basis-[calc(33.33%-6px)] sm:flex-none px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer text-center',
                    active
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>

          {financeStatus ? (
            <Card className="border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{financeStatus}</span>
              </div>
              <Link
                to={activeFinanceMeta.targetRoute}
                className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 underline"
              >
                Abrir aba {activeFinanceMeta.label}
              </Link>
            </Card>
          ) : null}

          <Card className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Importar {activeFinanceMeta.label}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {activeFinanceMeta.description}
                </p>
              </div>
              {financeSection !== 'bills' && financeSection !== 'recurring' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <label
                    htmlFor="finance-ref-month"
                    className="text-xs text-[var(--text-secondary)]"
                  >
                    Mês de destino:
                  </label>
                  <input
                    id="finance-ref-month"
                    type="month"
                    value={financeTargetMonth}
                    onChange={(e) => setFinanceTargetMonth(e.target.value)}
                    className={cn(INPUT_CLASS, 'font-tabular')}
                  />
                </div>
              ) : null}
            </div>

            {financeSection === 'settlements' ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="settlement-default-person"
                  className="text-xs text-[var(--text-secondary)] shrink-0"
                >
                  Pessoa padrão (opcional, se não houver cabeçalho):
                </label>
                <input
                  id="settlement-default-person"
                  type="text"
                  placeholder="Ex.: Nome da pessoa"
                  value={settlementDefaultPerson}
                  onChange={(e) => setSettlementDefaultPerson(e.target.value)}
                  className={cn(INPUT_CLASS, 'sm:w-56 text-xs')}
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Carregar arquivo .txt</span>
                <input
                  id="finance-import-file"
                  type="file"
                  accept=".txt,.md,text/plain"
                  onChange={handleFinanceFileChange}
                  className="sr-only"
                />
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                ou cole as linhas abaixo
              </span>
            </div>

            <textarea
              id="finance-import-textarea"
              rows={7}
              placeholder={activeFinanceMeta.placeholder}
              value={currentFinanceText}
              onChange={(e) => setCurrentFinanceText(e.target.value)}
              className={cn(INPUT_CLASS, 'w-full font-tabular text-xs')}
            />

            <div className="flex justify-end">
              <Button
                id="finance-analyze-btn"
                onClick={handleAnalyzeFinance}
                disabled={!currentFinanceText.trim()}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Analisar e pré-visualizar</span>
              </Button>
            </div>
          </Card>

          {financePreview ? (
            <div className="space-y-4">
              {financePreview.warnings.length > 0 ? (
                <Card className="border-amber-300 dark:border-amber-800 space-y-1">
                  {financePreview.warnings.map((w, idx) => (
                    <p
                      key={idx}
                      className="text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5"
                    >
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{w}</span>
                    </p>
                  ))}
                </Card>
              ) : null}

              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {financePreview.expenses.length > 0 ? (
                    <Badge tone="amber">
                      {financePreview.expenses.length} gastos
                    </Badge>
                  ) : null}
                  {financePreview.bills.length > 0 ? (
                    <Badge>{financePreview.bills.length} contas</Badge>
                  ) : null}
                  {financePreview.recurring.length > 0 ? (
                    <Badge tone="sky">
                      {financePreview.recurring.length} recorrentes
                    </Badge>
                  ) : null}
                  {financePreview.settlements.length > 0 ? (
                    <Badge tone="emerald">
                      {financePreview.settlements.reduce(
                        (s, p) => s + p.items.length,
                        0,
                      )}{' '}
                      acertos
                    </Badge>
                  ) : null}
                  {financePreview.investments.length > 0 ? (
                    <Badge tone="teal">
                      {financePreview.investments.length} investimentos
                    </Badge>
                  ) : null}
                </div>

                <Button
                  id="finance-confirm-import-btn"
                  onClick={handleImportFinance}
                  disabled={financeBusy || totalFinanceSelected === 0}
                >
                  {financeBusy
                    ? 'Importando...'
                    : `Importar ${totalFinanceSelected} selecionados`}
                </Button>
              </Card>

              {/* Expenses preview */}
              {financePreview.expenses.length > 0 ? (
                <Card className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    Gastos ({financePreview.expenses.length})
                  </h3>
                  <div className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto">
                    {financePreview.expenses.map((exp) => (
                      <div
                        key={exp.tempId}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={exp.selected}
                            onChange={(e) =>
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      expenses: prev.expenses.map((row) =>
                                        row.tempId === exp.tempId
                                          ? { ...row, selected: e.target.checked }
                                          : row,
                                      ),
                                    }
                                  : null,
                              )
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          <input
                            type="text"
                            aria-label={`Categoria ${exp.tempId}`}
                            value={exp.category}
                            onChange={(e) =>
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      expenses: prev.expenses.map((row) =>
                                        row.tempId === exp.tempId
                                          ? { ...row, category: e.target.value }
                                          : row,
                                      ),
                                    }
                                  : null,
                              )
                            }
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2 py-1 text-xs w-32"
                          />
                          {exp.note ? (
                            <span className="text-[var(--text-muted)]">
                              ({exp.note})
                            </span>
                          ) : null}
                          {exp.isDuplicate ? (
                            <Badge tone="amber">Duplicado</Badge>
                          ) : null}
                        </div>
                        <span className="font-semibold font-tabular">
                          {formatCurrencyBrl(exp.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              {/* Settlements preview */}
              {financePreview.settlements.length > 0 ? (
                <Card className="space-y-3">
                  <h3 className="text-sm font-semibold">Acertos</h3>
                  {financePreview.settlements.map((block) => (
                    <div key={block.tempId} className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {block.name}
                        </p>
                        {block.allowanceNeedsValue ? (
                          <Badge tone="amber">
                            Auxílio: X (pendente)
                          </Badge>
                        ) : block.allowanceAmount != null ? (
                          <Badge tone="emerald">
                            Auxílio: {formatCurrencyBrl(block.allowanceAmount)}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {block.items.map((item) => (
                          <div
                            key={item.tempId}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={item.selected}
                                onChange={(e) =>
                                  setFinancePreview((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          settlements: prev.settlements.map((b) =>
                                            b.tempId === block.tempId
                                              ? {
                                                  ...b,
                                                  items: b.items.map((i) =>
                                                    i.tempId === item.tempId
                                                      ? {
                                                          ...i,
                                                          selected:
                                                            e.target.checked,
                                                        }
                                                      : i,
                                                  ),
                                                }
                                              : b,
                                          ),
                                        }
                                      : null,
                                  )
                                }
                                className="accent-[var(--accent-primary)]"
                              />
                              <span className="truncate">{item.description}</span>
                              {item.occurredOn ? (
                                <span className="text-[var(--text-muted)] font-tabular">
                                  ({formatIsoToDayMonth(item.occurredOn)})
                                </span>
                              ) : null}
                              {item.installmentsRemaining ? (
                                <Badge tone="sky">
                                  x{item.installmentsRemaining}
                                </Badge>
                              ) : null}
                              {item.isDuplicate ? (
                                <Badge tone="amber">Duplicado</Badge>
                              ) : null}
                            </div>
                            <span className="font-tabular font-semibold shrink-0">
                              {item.direction === 'credit' ? '+' : '-'}
                              {formatCurrencyBrl(item.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </Card>
              ) : null}

              {/* Bills & Recurring preview */}
              {financePreview.bills.length > 0 ? (
                <Card className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    Contas ({financePreview.bills.length})
                  </h3>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {financePreview.bills.map((bill) => (
                      <label
                        key={bill.tempId}
                        className="py-2 flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={bill.selected}
                            onChange={(e) =>
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      bills: prev.bills.map((b) =>
                                        b.tempId === bill.tempId
                                          ? {
                                              ...b,
                                              selected: e.target.checked,
                                            }
                                          : b,
                                      ),
                                    }
                                  : null,
                              )
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          <span>{bill.name}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          {bill.dueDay ? (
                            <Badge>Dia {bill.dueDay}</Badge>
                          ) : null}
                          {bill.isDuplicate ? (
                            <Badge tone="amber">Duplicado</Badge>
                          ) : null}
                        </span>
                      </label>
                    ))}
                  </div>
                </Card>
              ) : null}

              {financePreview.recurring.length > 0 ? (
                <Card className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    Recorrentes ({financePreview.recurring.length})
                  </h3>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {financePreview.recurring.map((rec) => (
                      <div
                        key={rec.tempId}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={rec.selected}
                            onChange={(e) =>
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      recurring: prev.recurring.map((r) =>
                                        r.tempId === rec.tempId
                                          ? {
                                              ...r,
                                              selected: e.target.checked,
                                            }
                                          : r,
                                      ),
                                    }
                                  : null,
                              )
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          <span className="truncate">{rec.name}</span>
                          <Badge>{FREQUENCY_LABELS[rec.frequency]}</Badge>
                          {rec.isDuplicate ? (
                            <Badge tone="amber">Duplicado</Badge>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {rec.frequency === 'monthly' ? (
                            <label className="inline-flex items-center gap-1 text-[var(--text-secondary)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={rec.isFixedMonthly}
                                onChange={(e) =>
                                  setFinancePreview((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          recurring: prev.recurring.map((r) =>
                                            r.tempId === rec.tempId
                                              ? {
                                                  ...r,
                                                  isFixedMonthly:
                                                    e.target.checked,
                                                }
                                              : r,
                                          ),
                                        }
                                      : null,
                                  )
                                }
                                className="accent-[var(--accent-primary)]"
                              />
                              <span>É recorrente?</span>
                            </label>
                          ) : null}
                          <span className="font-tabular font-semibold">
                            {formatCurrencyBrl(rec.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              {/* Investments preview (with currency, check date DD/MM, and editable value for X) */}
              {financePreview.investments.length > 0 ? (
                <Card className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    Investimentos ({financePreview.investments.length})
                  </h3>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {financePreview.investments.map((inv) => (
                      <div
                        key={inv.tempId}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={inv.selected}
                            onChange={(e) =>
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      investments: prev.investments.map((i) =>
                                        i.tempId === inv.tempId
                                          ? { ...i, selected: e.target.checked }
                                          : i,
                                      ),
                                    }
                                  : null,
                              )
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          <Badge>{inv.group}</Badge>
                          <span className="font-medium truncate">
                            {inv.asset}
                          </span>
                          <Badge tone={inv.currency === 'USD' ? 'sky' : 'neutral'}>
                            {inv.currency === 'USD' ? 'US$' : 'R$'}
                          </Badge>
                          {inv.needsAmount ? (
                            <Badge tone="amber">Preencher valor</Badge>
                          ) : null}
                          {inv.isDuplicate ? (
                            <Badge tone="amber">Duplicado</Badge>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Moeda de ${inv.asset}`}
                            value={inv.currency}
                            onChange={(e) => {
                              const currency = e.target.value as InvestmentCurrency;
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      investments: prev.investments.map((i) =>
                                        i.tempId === inv.tempId
                                          ? { ...i, currency }
                                          : i,
                                      ),
                                    }
                                  : null,
                              );
                            }}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-1.5 py-1 text-xs"
                          >
                            <option value="BRL">R$</option>
                            <option value="USD">US$</option>
                          </select>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Data de conferência de ${inv.asset}`}
                            placeholder="DD/MM"
                            defaultValue={formatIsoToDayMonth(inv.recordedOn)}
                            onBlur={(e) => {
                              const parsed = parseShortDayMonth(
                                e.target.value,
                                inv.month,
                              );
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      investments: prev.investments.map((i) =>
                                        i.tempId === inv.tempId
                                          ? {
                                              ...i,
                                              recordedOn:
                                                parsed && parsed !== 'invalid'
                                                  ? parsed
                                                  : undefined,
                                            }
                                          : i,
                                      ),
                                    }
                                  : null,
                              );
                            }}
                            className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2 py-1 text-xs font-tabular"
                          />
                          <input
                            type="number"
                            step="0.01"
                            aria-label={`Valor de ${inv.asset}`}
                            value={inv.amount || ''}
                            placeholder="0,00"
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setFinancePreview((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      investments: prev.investments.map((i) =>
                                        i.tempId === inv.tempId
                                          ? {
                                              ...i,
                                              amount: val,
                                              needsAmount: val <= 0,
                                              selected:
                                                val > 0 ? true : i.selected,
                                            }
                                          : i,
                                      ),
                                    }
                                  : null,
                              );
                            }}
                            className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2 py-1 text-xs font-tabular"
                          />
                          <span className="sr-only">
                            {formatCurrencyByCode(inv.amount, inv.currency)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ==================== TAB: BACKUP JSON ==================== */}
      {activeTab === 'backup' ? (
        <div className="space-y-4">
          {backupStatus ? (
            <Card className="border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 flex items-center gap-2 text-sm font-medium text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{backupStatus}</span>
            </Card>
          ) : null}

          {backupError ? (
            <Card className="border-rose-300 dark:border-rose-800 bg-[var(--danger-soft)] text-sm text-[var(--danger-primary)]">
              {backupError}
            </Card>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Exportar backup completo
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Gera um arquivo JSON com todos os seus registros de Saúde, Compromissos e Financeiro para guardar com segurança ou levar para outro aparelho.
              </p>
              <Button id="backup-export-btn" onClick={handleExportJson}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Baixar backup (.json)</span>
              </Button>
            </Card>

            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Restaurar backup (.json)
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Carregue um arquivo exportado pelo Controle para revisar a quantidade de registros e escolher entre mesclar ou substituir.
              </p>
              <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer">
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Selecionar arquivo JSON</span>
                <input
                  id="backup-restore-file"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleBackupFileChange}
                  className="sr-only"
                />
              </label>
            </Card>
          </div>

          {backupPreview ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold">
                    Prévia do backup ({backupPreview.totalRecords} registros)
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Exportado em{' '}
                    {new Date(backupPreview.payload.exportedAt).toLocaleString(
                      'pt-BR',
                    )}
                  </p>
                </div>
                <Badge tone="teal">Arquivo válido</Badge>
              </div>

              <dl className="grid gap-2 sm:grid-cols-2 text-xs">
                {BACKUP_DOMAIN_STORES.filter(
                  (store) => backupPreview.counts[store] > 0,
                ).map((store) => (
                  <div
                    key={store}
                    className="flex items-center justify-between rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] px-3 py-2"
                  >
                    <dt className="text-[var(--text-secondary)]">
                      {STORE_LABELS_PT[store]}
                    </dt>
                    <dd className="font-semibold font-tabular text-[var(--text-primary)]">
                      {backupPreview.counts[store]}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-4 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="backup-mode"
                      checked={backupMode === 'merge'}
                      onChange={() => setBackupMode('merge')}
                      className="accent-[var(--accent-primary)]"
                    />
                    <span>Mesclar (preserva registros existentes)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="backup-mode"
                      checked={backupMode === 'merge_update'}
                      onChange={() => setBackupMode('merge_update')}
                      className="accent-[var(--accent-primary)]"
                    />
                    <span>Mesclar e atualizar existentes (sobrescreve apenas IDs do arquivo)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="backup-mode"
                      checked={backupMode === 'replace'}
                      onChange={() => setBackupMode('replace')}
                      className="accent-[var(--accent-primary)]"
                    />
                    <span>Substituir dados locais</span>
                  </label>
                </div>

                <Button
                  id="backup-confirm-restore-btn"
                  onClick={handleRestoreBackup}
                  disabled={backupBusy}
                >
                  {backupBusy ? 'Restaurando...' : 'Confirmar restauração'}
                </Button>
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
