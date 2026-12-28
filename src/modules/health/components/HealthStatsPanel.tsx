import { Dumbbell, Moon, Scale, Utensils } from 'lucide-react';
import { Card, cn } from '@/components/ui/primitives';
import {
  formatSleepDuration,
  formatWeightKg,
  MEAL_LABELS,
  type HealthStats,
} from '../utils';

export function HealthStatsPanel({ stats }: { stats: HealthStats }) {
  if (stats.totalDays === 0) {
    return (
      <Card className="py-10 text-center text-sm text-[var(--text-secondary)]">
        Nenhum registro neste período para calcular estatísticas.
      </Card>
    );
  }

  const deltaLabel =
    stats.weight.delta == null
      ? '—'
      : `${stats.weight.delta > 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 2,
        }).format(stats.weight.delta)} kg`;

  return (
    <div className="space-y-4">
      {/* Top KPI Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Dias registrados</span>
            <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)]">
            {stats.totalDays}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Variação de peso:{' '}
            <span className="font-tabular font-medium text-[var(--text-primary)]">
              {deltaLabel}
            </span>
          </p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Média de sono</span>
            <Moon className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)]">
            {formatSleepDuration(stats.sleep.averageMinutes)}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {stats.sleep.count > 0
              ? `${stats.sleep.percentAbove7h}% das noites ≥ 7h`
              : 'Sem registros de sono'}
          </p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Exercício / semana</span>
            <Dumbbell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)]">
            {new Intl.NumberFormat('pt-BR', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }).format(stats.exercise.averageDaysPerWeek)}{' '}
            <span className="text-sm font-normal text-[var(--text-muted)]">dias</span>
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {stats.exercise.activeDays} ativos · {stats.exercise.restDays} descanso
          </p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Dias com refeição pulada</span>
            <Utensils className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)]">
            {stats.meals.daysWithAnySkipped}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {stats.meals.totalSkippedMeals}{' '}
            {stats.meals.totalSkippedMeals === 1
              ? 'refeição pulada no total'
              : 'refeições puladas no total'}
          </p>
        </Card>
      </div>

      {/* Detailed Panels */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Skipped meals breakdown */}
        <Card className="space-y-4">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Refeições puladas por período
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Proporção considerando {stats.totalDays}{' '}
              {stats.totalDays === 1 ? 'dia registrado' : 'dias registrados'}
            </p>
          </div>

          <div className="space-y-3">
            {MEAL_LABELS.map((meal) => {
              const data = stats.meals.byMeal[meal.key];
              return (
                <div key={meal.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[var(--text-primary)]">
                      {meal.label}
                    </span>
                    <span className="font-tabular text-xs text-[var(--text-secondary)]">
                      {data.count} {data.count === 1 ? 'dia' : 'dias'} ({data.percent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        data.count > 0
                          ? 'bg-amber-500 dark:bg-amber-400'
                          : 'bg-transparent',
                      )}
                      style={{ width: `${Math.min(100, data.percent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Top exercises & sequence */}
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Atividades mais frequentes
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Maior sequência ativa: {stats.exercise.longestStreak}{' '}
                {stats.exercise.longestStreak === 1 ? 'dia' : 'dias'}
              </p>
            </div>
          </div>

          {stats.exercise.topActivities.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-4">
              Ainda não há atividades registradas neste período.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {stats.exercise.topActivities.map((act) => {
                const maxCount = stats.exercise.topActivities[0].count || 1;
                const widthPct = Math.round((act.count / maxCount) * 100);
                return (
                  <li key={act.name} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[var(--text-primary)] truncate pr-2">
                        {act.name}
                      </span>
                      <span className="font-tabular text-xs text-[var(--text-secondary)] shrink-0">
                        {act.count}×
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Weight & Sleep extremes */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Resumo de peso
          </h3>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">Primeiro</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatWeightKg(stats.weight.first)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Mais recente</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatWeightKg(stats.weight.latest)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Menor</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatWeightKg(stats.weight.min)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Maior</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatWeightKg(stats.weight.max)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Resumo de sono
          </h3>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">Média</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatSleepDuration(stats.sleep.averageMinutes)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Noites registradas</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {stats.sleep.count}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Mais curta</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatSleepDuration(stats.sleep.minMinutes)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Mais longa</dt>
              <dd className="text-sm font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatSleepDuration(stats.sleep.maxMinutes)}
              </dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
