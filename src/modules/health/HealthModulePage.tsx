import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Dumbbell,
  LineChart,
  Moon,
  Pencil,
  Plus,
  Scale,
  Search,
  Trash2,
  Upload,
  Utensils,
} from 'lucide-react';
import type { HealthEntry } from '@/core/types/entities';
import { subscribeStorageChanges } from '@/core/storage/events';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  cn,
} from '@/components/ui/primitives';
import { healthRepository, type SaveHealthEntryInput } from './repository';
import {
  buildSleepSeries,
  buildWeightSeries,
  calculateSleepMinutes,
  canonicalizeActivityCategory,
  computeHealthStats,
  countSkippedMealsInEntry,
  filterEntriesByPeriod,
  formatDateShortPtBr,
  formatSleepDuration,
  formatWeightKg,
  getMissingHealthFields,
  getTodayIsoDate,
  MEAL_LABELS,
  PERIOD_OPTIONS,
  type HealthPeriod,
} from './utils';
import { HealthEntryForm } from './components/HealthEntryForm';
import { HealthLineChart } from './components/HealthLineChart';
import { HealthStatsPanel } from './components/HealthStatsPanel';

type HealthTab = 'diary' | 'charts' | 'stats';
type QuickFilter = 'all' | 'incomplete' | 'exercise' | 'weight' | 'skipped';

const TABS: Array<{ id: HealthTab; label: string; icon: typeof BookOpen }> = [
  { id: 'diary', label: 'Diário', icon: BookOpen },
  { id: 'charts', label: 'Gráficos', icon: LineChart },
  { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
];

export function HealthModulePage() {
  const todayIso = getTodayIsoDate();
  const [entries, setEntries] = useState<HealthEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<HealthTab>('diary');
  const [period, setPeriod] = useState<HealthPeriod>('30d');
  const [chartMetric, setChartMetric] = useState<'weight' | 'sleep'>('weight');
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<HealthEntry | null>(null);
  const [defaultFormDate, setDefaultFormDate] = useState<string>(todayIso);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const loadEntries = useCallback(async () => {
    const data = await healthRepository.listSortedDesc();
    setEntries(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadEntries();
    return subscribeStorageChanges((ev) => {
      if (ev.source === 'remote' && ev.storeName === 'health_entries') {
        void loadEntries();
      }
    });
  }, [loadEntries]);

  const periodEntries = useMemo(
    () => filterEntriesByPeriod(entries, period),
    [entries, period],
  );

  const stats = useMemo(
    () => computeHealthStats(periodEntries),
    [periodEntries],
  );

  const weightSeries = useMemo(
    () => buildWeightSeries(periodEntries),
    [periodEntries],
  );

  const sleepSeries = useMemo(
    () => buildSleepSeries(periodEntries),
    [periodEntries],
  );

  const recentActivities = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of entries) {
      for (const act of entry.exercise.activities) {
        const { key, label } = canonicalizeActivityCategory(act);
        if (!key) continue;
        const existing = counts.get(key);
        if (existing) existing.count += 1;
        else counts.set(key, { label, count: 1 });
      }
    }
    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((item) => item.label);
  }, [entries]);

  const todayEntry = useMemo(
    () => entries.find((e) => e.date === todayIso) ?? null,
    [entries, todayIso],
  );

  const incompletePastCount = useMemo(
    () =>
      entries.filter((e) => getMissingHealthFields(e, todayIso).isIncomplete)
        .length,
    [entries, todayIso],
  );

  const filteredDiaryEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (quickFilter === 'incomplete') {
        if (!getMissingHealthFields(entry, todayIso).isIncomplete) return false;
      } else if (quickFilter === 'exercise') {
        if (entry.exercise.isRest || entry.exercise.activities.length === 0) {
          return false;
        }
      } else if (quickFilter === 'weight') {
        if (entry.weightKg == null) return false;
      } else if (quickFilter === 'skipped') {
        if (countSkippedMealsInEntry(entry) === 0) return false;
      }

      if (!query) return true;
      const haystack = [
        entry.date,
        entry.weightNote,
        entry.sleepNote,
        entry.exercise.note,
        ...entry.exercise.activities,
        ...MEAL_LABELS.map((m) =>
          entry.meals[m.key].skipped ? 'pulei' : entry.meals[m.key].text,
        ),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [entries, quickFilter, search, todayIso]);

  const openNewForm = (date = todayIso) => {
    const existing = entries.find((e) => e.date === date) ?? null;
    setEditingEntry(existing);
    setDefaultFormDate(date);
    setFormOpen(true);
  };

  const openEditForm = (entry: HealthEntry) => {
    setEditingEntry(entry);
    setDefaultFormDate(entry.date);
    setFormOpen(true);
  };

  const handleSave = async (
    input: SaveHealthEntryInput,
    editingId?: string,
  ) => {
    await healthRepository.save(input, editingId);
    await loadEntries();
  };

  const handleConfirmDelete = async (id: string) => {
    await healthRepository.remove(id);
    setPendingDeleteId(null);
    await loadEntries();
  };

  const inRouter = useInRouterContext();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Saúde"
        description="Registros diários com foco em hoje, além de gráficos e estatísticas nas abas abaixo."
        actions={
          <div className="flex items-center gap-2">
            {inRouter ? (
              <Link
                to="/dados?tab=health"
                id="health-import-link"
                className="inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl text-sm font-medium border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Importar</span>
              </Link>
            ) : null}
            <Button
              id="health-new-entry-btn"
              onClick={() => openNewForm(todayIso)}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{todayEntry ? 'Editar hoje' : 'Registrar hoje'}</span>
            </Button>
          </div>
        }
      />

      {/* Tabs & Period Filter (period shown only in Charts and Stats) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Seções de saúde"
          className="inline-flex rounded-xl p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] self-start"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`health-tab-${tab.id}`}
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
                  selected
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab !== 'diary' ? (
          <div
            aria-label="Filtrar período"
            className="inline-flex rounded-xl p-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] self-start"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  id={`health-period-${opt.value}`}
                  aria-pressed={active}
                  onClick={() => setPeriod(opt.value)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer',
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
        ) : null}
      </div>

      {loading ? (
        <Card className="py-12 text-center text-sm text-[var(--text-muted)]">
          Carregando registros...
        </Card>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={Scale}
          accent="emerald"
          title="Nenhum registro de saúde ainda"
          description="Comece anotando peso, sono, refeições e exercício de hoje, ou importe seu histórico em texto com pré-visualização."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => openNewForm(todayIso)}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Criar primeiro registro</span>
              </Button>
              {inRouter ? (
                <Link
                  to="/dados?tab=health"
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-sm font-medium border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Importar histórico</span>
                </Link>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          {/* TAB: DIARY */}
          {activeTab === 'diary' ? (
            <div className="space-y-4">
              {/* Today Highlight Card when today has not been logged yet */}
              {!todayEntry ? (
                <Card className="border-[var(--accent-primary)]/40 bg-[var(--accent-soft)]/45 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge tone="teal">Hoje</Badge>
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {formatDateShortPtBr(todayIso)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Ainda não há registro para hoje. Toque para anotar refeições, exercício, peso ou sono.
                    </p>
                  </div>
                  <Button size="sm" onClick={() => openNewForm(todayIso)}>
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Preencher hoje</span>
                  </Button>
                </Card>
              ) : null}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search
                    className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="health-search"
                    type="search"
                    placeholder="Buscar refeição, exercício ou nota..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-9 pr-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'Todos'],
                      [
                        'incomplete',
                        incompletePastCount > 0
                          ? `Pendentes (${incompletePastCount})`
                          : 'Pendentes',
                      ],
                      ['exercise', 'Com treino'],
                      ['weight', 'Com peso'],
                      ['skipped', 'Ref. pulada'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setQuickFilter(key)}
                      className={cn(
                        'px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer border',
                        quickFilter === key
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                          : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDiaryEntries.length === 0 ? (
                <Card className="py-10 text-center space-y-2">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Nenhum dia encontrado para o filtro atual.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setQuickFilter('all');
                    }}
                  >
                    Limpar filtros
                  </Button>
                </Card>
              ) : (
                <div className="space-y-3">
                  {filteredDiaryEntries.map((entry) => {
                    const sleepMinutes =
                      entry.sleepMinutes ??
                      calculateSleepMinutes(entry.sleepStart, entry.sleepEnd);
                    const hasMeals = MEAL_LABELS.some(
                      (m) =>
                        entry.meals[m.key].skipped ||
                        entry.meals[m.key].text.trim().length > 0,
                    );
                    const skippedCount = countSkippedMealsInEntry(entry);
                    const isDeleting = pendingDeleteId === entry.id;
                    const isToday = entry.date === todayIso;
                    const missing = getMissingHealthFields(entry, todayIso);

                    return (
                      <Card
                        key={entry.id}
                        className={cn(
                          'space-y-3.5',
                          isToday &&
                            'border-[var(--accent-primary)]/50 ring-1 ring-[var(--accent-primary)]/20',
                          missing.isIncomplete &&
                            'border-amber-300 dark:border-amber-700/80 bg-amber-50/45 dark:bg-amber-950/20',
                        )}
                      >
                        {/* Entry Header */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                                {formatDateShortPtBr(entry.date)}
                              </h2>
                              {isToday ? <Badge tone="teal">Hoje</Badge> : null}
                              {missing.isIncomplete ? (
                                <Badge tone="amber">
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                  Faltando: {missing.summary}
                                </Badge>
                              ) : null}
                              {entry.exercise.isRest ? (
                                <Badge>Descanso</Badge>
                              ) : entry.exercise.activities.length > 0 ? (
                                entry.exercise.activities.map((activity, idx) => (
                                  <Badge key={`${activity}-${idx}`} tone="emerald">
                                    <Dumbbell className="w-3 h-3" aria-hidden="true" />
                                    {activity}
                                  </Badge>
                                ))
                              ) : null}
                              {skippedCount > 0 ? (
                                <Badge tone="amber">
                                  <Utensils className="w-3 h-3" aria-hidden="true" />
                                  {skippedCount}{' '}
                                  {skippedCount === 1
                                    ? 'refeição pulada'
                                    : 'refeições puladas'}
                                </Badge>
                              ) : null}
                            </div>

                            {/* Weight & Sleep inline metadata */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                              {entry.weightKg != null ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <Scale className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                  <strong className="font-tabular text-[var(--text-primary)]">
                                    {formatWeightKg(entry.weightKg)}
                                  </strong>
                                  {entry.weightNote ? (
                                    <span className="text-[var(--text-muted)]">
                                      ({entry.weightNote})
                                    </span>
                                  ) : null}
                                </span>
                              ) : null}

                              {sleepMinutes != null ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <Moon className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                                  <strong className="font-tabular text-[var(--text-primary)]">
                                    {formatSleepDuration(sleepMinutes)}
                                  </strong>
                                  {entry.sleepStart && entry.sleepEnd ? (
                                    <span className="font-tabular text-[var(--text-muted)]">
                                      {entry.sleepStart}–{entry.sleepEnd}
                                    </span>
                                  ) : null}
                                  {entry.sleepNote ? (
                                    <span className="text-[var(--text-muted)]">
                                      ({entry.sleepNote})
                                    </span>
                                  ) : null}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1">
                            {isDeleting ? (
                              <>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => handleConfirmDelete(entry.id)}
                                >
                                  Confirmar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setPendingDeleteId(null)}
                                >
                                  Cancelar
                                </Button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Editar registro de ${entry.date}`}
                                  onClick={() => openEditForm(entry)}
                                  className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Excluir registro de ${entry.date}`}
                                  onClick={() => setPendingDeleteId(entry.id)}
                                  className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger-primary)] hover:bg-[var(--danger-soft)] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Meals Grid */}
                        {hasMeals ? (
                          <dl className="grid gap-2 sm:grid-cols-2 pt-3 border-t border-[var(--border-subtle)]">
                            {MEAL_LABELS.map((meal) => {
                              const item = entry.meals[meal.key];
                              if (!item.skipped && !item.text.trim()) return null;
                              return (
                                <div key={meal.key} className="text-sm">
                                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                                    {meal.label}
                                  </dt>
                                  <dd
                                    className={cn(
                                      'mt-0.5 leading-snug',
                                      item.skipped
                                        ? 'text-amber-700 dark:text-amber-300 font-medium'
                                        : 'text-[var(--text-secondary)]',
                                    )}
                                  >
                                    {item.skipped ? 'Pulei' : item.text}
                                  </dd>
                                </div>
                              );
                            })}
                          </dl>
                        ) : null}

                        {entry.exercise.note ? (
                          <p className="text-xs text-[var(--text-muted)] pt-1">
                            Nota do exercício: {entry.exercise.note}
                          </p>
                        ) : null}
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* TAB: CHARTS */}
          {activeTab === 'charts' ? (
            <div className="space-y-4">
              <div className="inline-flex rounded-xl p-1 bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  id="health-chart-toggle-weight"
                  aria-pressed={chartMetric === 'weight'}
                  onClick={() => setChartMetric('weight')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
                    chartMetric === 'weight'
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Scale className="w-4 h-4" aria-hidden="true" />
                  <span>Evolução de peso</span>
                </button>
                <button
                  type="button"
                  id="health-chart-toggle-sleep"
                  aria-pressed={chartMetric === 'sleep'}
                  onClick={() => setChartMetric('sleep')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
                    chartMetric === 'sleep'
                      ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Moon className="w-4 h-4" aria-hidden="true" />
                  <span>Evolução de sono</span>
                </button>
              </div>

              {chartMetric === 'weight' ? (
                <HealthLineChart
                  title="Evolução de peso"
                  subtitle="Toque ou passe o mouse nos pontos para ver o detalhe de cada dia"
                  points={weightSeries}
                  unitSuffix="kg"
                  strokeColor="#059669"
                  fillColor="#10b981"
                  formatTick={(v) =>
                    new Intl.NumberFormat('pt-BR', {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    }).format(v)
                  }
                  emptyMessage="Nenhum peso registrado neste período. Adicione o peso no registro diário para acompanhar sua evolução."
                />
              ) : (
                <HealthLineChart
                  title="Evolução de sono"
                  subtitle="Duração calculada automaticamente, incluindo virada da meia-noite"
                  points={sleepSeries}
                  unitSuffix="h"
                  strokeColor="#0284c7"
                  fillColor="#38bdf8"
                  formatTick={(v) =>
                    new Intl.NumberFormat('pt-BR', {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    }).format(v)
                  }
                  referenceLine={{ value: 7, label: 'Ref. 7h' }}
                  emptyMessage="Nenhuma noite com horário de sono completo neste período."
                />
              )}
            </div>
          ) : null}

          {/* TAB: STATS */}
          {activeTab === 'stats' ? <HealthStatsPanel stats={stats} /> : null}
        </>
      )}

      <HealthEntryForm
        open={formOpen}
        initialEntry={editingEntry}
        defaultDate={defaultFormDate}
        recentActivities={recentActivities}
        onClose={() => setFormOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
