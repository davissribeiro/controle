import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Copy,
  Download,
  Lock,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  FinanceExpense,
  FinanceInvestmentSnapshot,
  FinanceRecurringItem,
} from '@/core/types/entities';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  cn,
} from '@/components/ui/primitives';
import {
  calculateMonthlyEquivalent,
  formatCurrencyBrl,
  formatMonthKeyPtBr,
} from '../utils';
import { formatSignedCurrencyBrl } from '../settlementsUtils';
import {
  computeCategoryAverages,
  computeMonthComparison,
  computeMonthlyExpenseSeries,
  computeNetWorthSeries,
  FINANCE_STATS_PERIOD_OPTIONS,
  formatFinanceAnalysisExport,
  getPeriodMonthKeys,
  type FinanceStatsPeriod,
} from '../statsUtils';
import { MonthlyExpenseBarChart, NetWorthLineChart } from './FinanceCharts';
import { InvestmentsLockGate } from './InvestmentsLockGate';

interface FinanceStatsTabProps {
  monthKey: string;
  allExpenses: FinanceExpense[];
  recurringItems: FinanceRecurringItem[];
  allSnapshots: FinanceInvestmentSnapshot[];
  onSelectMonth?: (monthKey: string) => void;
}

export function FinanceStatsTab({
  monthKey,
  allExpenses,
  recurringItems,
  allSnapshots,
  onSelectMonth,
}: FinanceStatsTabProps) {
  const [period, setPeriod] = useState<FinanceStatsPeriod>('6m');
  const [patrimonyExpanded, setPatrimonyExpanded] = useState(false);
  const [patrimonyUnlockedForExport, setPatrimonyUnlockedForExport] =
    useState(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [includeInvestments, setIncludeInvestments] = useState(false);
  const [copied, setCopied] = useState(false);

  const observedMonths = useMemo(() => {
    const months = new Set<string>();
    for (const exp of allExpenses) months.add(exp.month);
    for (const snap of allSnapshots) {
      if (snap.entries.length > 0) months.add(snap.month);
    }
    return [...months];
  }, [allExpenses, allSnapshots]);

  const periodMonths = useMemo(
    () => getPeriodMonthKeys(observedMonths, period, monthKey),
    [observedMonths, period, monthKey],
  );

  const expenseSeries = useMemo(
    () => computeMonthlyExpenseSeries(allExpenses, periodMonths),
    [allExpenses, periodMonths],
  );

  const categoryAverages = useMemo(
    () => computeCategoryAverages(allExpenses, periodMonths),
    [allExpenses, periodMonths],
  );

  const comparison = useMemo(
    () => computeMonthComparison(allExpenses, monthKey),
    [allExpenses, monthKey],
  );

  const netWorthSeries = useMemo(
    () => computeNetWorthSeries(allSnapshots, periodMonths),
    [allSnapshots, periodMonths],
  );

  const activeMonthsCount = expenseSeries.filter((p) => p.total > 0).length;
  const periodTotal = useMemo(
    () =>
      Math.round(expenseSeries.reduce((s, p) => s + p.total, 0) * 100) / 100,
    [expenseSeries],
  );
  const monthlyAvg =
    activeMonthsCount > 0
      ? Math.round((periodTotal / activeMonthsCount) * 100) / 100
      : 0;

  const recurringMonthlyEq = useMemo(
    () =>
      Math.round(
        recurringItems
          .filter((r) => r.active)
          .reduce((sum, r) => sum + calculateMonthlyEquivalent(r), 0) * 100,
      ) / 100,
    [recurringItems],
  );

  const currentMonthExpenses = useMemo(
    () => allExpenses.filter((e) => e.month === monthKey),
    [allExpenses, monthKey],
  );

  const periodLabel =
    FINANCE_STATS_PERIOD_OPTIONS.find((o) => o.value === period)?.label ??
    '6 meses';

  const exportText = useMemo(
    () =>
      formatFinanceAnalysisExport({
        periodLabel,
        currentMonth: monthKey,
        expenseSeries,
        categoryAverages,
        comparison,
        recurringItems,
        currentMonthExpenses,
        netWorthSeries,
        includeInvestments: includeInvestments && patrimonyUnlockedForExport,
      }),
    [
      periodLabel,
      monthKey,
      expenseSeries,
      categoryAverages,
      comparison,
      recurringItems,
      currentMonthExpenses,
      netWorthSeries,
      includeInvestments,
      patrimonyUnlockedForExport,
    ],
  );

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadExport = () => {
    const blob = new Blob([exportText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resumo-financeiro-${monthKey}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const hasAnyExpenses = allExpenses.length > 0;

  return (
    <div className="space-y-5">
      {/* Period Selector & Export CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          aria-label="Período das estatísticas"
          className="inline-flex rounded-xl p-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] self-start"
        >
          {FINANCE_STATS_PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                id={`finance-stats-period-${opt.value}`}
                aria-pressed={active}
                onClick={() => setPeriod(opt.value)}
                className={cn(
                  'px-3 py-1 rounded-lg text-xs font-medium cursor-pointer',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <Button
          variant="secondary"
          size="sm"
          id="finance-export-summary-btn"
          onClick={() => {
            setCopied(false);
            setExportOpen(true);
          }}
          className="self-start sm:self-auto"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Exportar resumo</span>
        </Button>
      </div>

      {!hasAnyExpenses ? (
        <EmptyState
          icon={BarChart3}
          accent="amber"
          title="Sem gastos registrados para analisar"
          description="Adicione lançamentos na aba Gastos para visualizar evolução mensal, médias por categoria e comparativos mês a mês."
        />
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4 space-y-1">
              <p className="text-xs text-[var(--text-muted)]">Gastos no mês</p>
              <p className="text-xl font-semibold font-tabular text-[var(--text-primary)]">
                {formatCurrencyBrl(comparison.currentTotal)}
              </p>
              <p className="text-xs text-[var(--text-secondary)] font-tabular">
                {comparison.previousTotal > 0 ? (
                  <span
                    className={cn(
                      'inline-flex items-center gap-0.5 font-medium',
                      comparison.delta > 0
                        ? 'text-rose-700 dark:text-rose-300'
                        : comparison.delta < 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-[var(--text-secondary)]',
                    )}
                  >
                    {comparison.delta > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : comparison.delta < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : null}
                    {formatSignedCurrencyBrl(comparison.delta)} vs. anterior
                  </span>
                ) : (
                  'Sem base no mês anterior'
                )}
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <p className="text-xs text-[var(--text-muted)]">Média mensal</p>
              <p className="text-xl font-semibold font-tabular text-[var(--text-primary)]">
                {formatCurrencyBrl(monthlyAvg)}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {activeMonthsCount}{' '}
                {activeMonthsCount === 1 ? 'mês com gastos' : 'meses com gastos'}
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <p className="text-xs text-[var(--text-muted)]">Maior categoria</p>
              <p className="text-lg font-semibold text-[var(--text-primary)] truncate">
                {categoryAverages[0]?.category ?? '—'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] font-tabular">
                {categoryAverages[0]
                  ? `${formatCurrencyBrl(categoryAverages[0].averagePerMonth)}/mês (${categoryAverages[0].percent}%)`
                  : '—'}
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <p className="text-xs text-[var(--text-muted)]">
                Assinaturas (equiv./mês)
              </p>
              <p className="text-xl font-semibold font-tabular text-[var(--text-primary)]">
                {formatCurrencyBrl(recurringMonthlyEq)}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {recurringItems.filter((r) => r.active).length} ativas
              </p>
            </Card>
          </div>

          {/* Monthly Evolution Chart */}
          <MonthlyExpenseBarChart
            points={expenseSeries}
            selectedMonth={monthKey}
            onSelectMonth={onSelectMonth}
          />

          {/* Two-column detailed analytics */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Category Averages */}
            <Card className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Médias por categoria
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Total acumulado e média mensal no período ({periodLabel})
                </p>
              </div>

              <ul className="space-y-3">
                {categoryAverages.slice(0, 8).map((row) => (
                  <li key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        {row.category}
                      </span>
                      <span className="font-tabular text-xs text-[var(--text-secondary)] shrink-0">
                        {formatCurrencyBrl(row.averagePerMonth)}/mês · {row.percent}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                        style={{ width: `${Math.min(100, row.percent)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            {/* Month-over-Month Comparison */}
            <Card className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Comparativo mês a mês
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {formatMonthKeyPtBr(comparison.currentMonth)} vs.{' '}
                  {formatMonthKeyPtBr(comparison.previousMonth)}
                </p>
              </div>

              {comparison.categories.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  Sem dados suficientes para comparar estes meses.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {comparison.categories.slice(0, 8).map((cat) => (
                    <li
                      key={cat.category}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {cat.category}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] font-tabular">
                          {formatCurrencyBrl(cat.previousTotal)} →{' '}
                          {formatCurrencyBrl(cat.currentTotal)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'text-xs font-semibold font-tabular shrink-0 px-2 py-0.5 rounded-full',
                          cat.delta > 0
                            ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                            : cat.delta < 0
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]',
                        )}
                      >
                        {formatSignedCurrencyBrl(cat.delta)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Protected Net Worth Evolution */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp
              className="w-5 h-5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Evolução de patrimônio
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Área protegida pela mesma senha da aba de Investimentos
              </p>
            </div>
          </div>

          {!patrimonyExpanded ? (
            <Button
              variant="secondary"
              size="sm"
              id="stats-unlock-patrimony-btn"
              onClick={() => setPatrimonyExpanded(true)}
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mostrar patrimônio</span>
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPatrimonyExpanded(false);
                setPatrimonyUnlockedForExport(false);
                setIncludeInvestments(false);
              }}
            >
              Ocultar
            </Button>
          )}
        </div>

        {patrimonyExpanded ? (
          <InvestmentsLockGate
            onUnlockedChange={(isOpen) => {
              setPatrimonyUnlockedForExport(isOpen);
              if (!isOpen) setIncludeInvestments(false);
            }}
          >
            {({ lockNow }) => (
              <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between">
                  <Badge tone="emerald">Desbloqueado nesta visualização</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      lockNow();
                      setPatrimonyUnlockedForExport(false);
                      setIncludeInvestments(false);
                    }}
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Bloquear</span>
                  </Button>
                </div>
                <NetWorthLineChart points={netWorthSeries} />
              </div>
            )}
          </InvestmentsLockGate>
        ) : null}
      </Card>

      {/* Export Summary Modal */}
      {exportOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-export-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExportOpen(false);
          }}
        >
          <div className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
              <div>
                <h2 id="finance-export-title" className="text-base font-semibold">
                  Resumo financeiro para análise
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Texto estruturado pronto para copiar ou salvar em arquivo.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar exportação"
                onClick={() => setExportOpen(false)}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {patrimonyUnlockedForExport && netWorthSeries.length > 0 ? (
                <label className="flex items-center gap-2.5 text-sm text-[var(--text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeInvestments}
                    onChange={(e) => setIncludeInvestments(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-[var(--accent-primary)]"
                  />
                  <span>Incluir evolução patrimonial neste resumo</span>
                </label>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Por segurança, os dados de patrimônio ficam fora do resumo enquanto estiverem bloqueados.
                </p>
              )}

              <pre
                id="finance-export-preview"
                className="whitespace-pre-wrap rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-4 text-xs font-tabular text-[var(--text-primary)] max-h-80 overflow-y-auto"
              >
                {exportText}
              </pre>
            </div>

            <div className="px-5 py-4 safe-bottom border-t border-[var(--border-subtle)] flex flex-wrap justify-end gap-2 shrink-0">
              <Button
                variant="secondary"
                id="finance-export-copy-btn"
                onClick={handleCopyExport}
              >
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>{copied ? 'Copiado!' : 'Copiar texto'}</span>
              </Button>
              <Button
                id="finance-export-download-btn"
                onClick={handleDownloadExport}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Baixar .md</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
