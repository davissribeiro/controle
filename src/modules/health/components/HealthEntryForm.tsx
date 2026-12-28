import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Dumbbell, Moon, Scale, Utensils, X } from 'lucide-react';
import type { HealthEntry } from '@/core/types/entities';
import { Button, cn } from '@/components/ui/primitives';
import {
  calculateSleepMinutes,
  createEmptyMeals,
  formatSleepDuration,
  getTodayIsoDate,
  MEAL_LABELS,
  parseActivitiesInput,
  parseWeightInput,
  type MealKey,
} from '../utils';
import type { SaveHealthEntryInput } from '../repository';

interface HealthEntryFormProps {
  open: boolean;
  initialEntry?: HealthEntry | null;
  defaultDate?: string;
  recentActivities?: string[];
  onClose: () => void;
  onSave: (input: SaveHealthEntryInput, editingId?: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function HealthEntryForm({
  open,
  initialEntry,
  defaultDate,
  recentActivities = [],
  onClose,
  onSave,
}: HealthEntryFormProps) {
  const [date, setDate] = useState(getTodayIsoDate());
  const [weightRaw, setWeightRaw] = useState('');
  const [weightNote, setWeightNote] = useState('');
  const [sleepStart, setSleepStart] = useState('');
  const [sleepEnd, setSleepEnd] = useState('');
  const [sleepNote, setSleepNote] = useState('');
  const [meals, setMeals] = useState(createEmptyMeals);
  const [isRest, setIsRest] = useState(false);
  const [activitiesRaw, setActivitiesRaw] = useState('');
  const [exerciseNote, setExerciseNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialEntry) {
      setDate(initialEntry.date);
      setWeightRaw(
        initialEntry.weightKg != null
          ? String(initialEntry.weightKg).replace('.', ',')
          : '',
      );
      setWeightNote(initialEntry.weightNote ?? '');
      setSleepStart(initialEntry.sleepStart ?? '');
      setSleepEnd(initialEntry.sleepEnd ?? '');
      setSleepNote(initialEntry.sleepNote ?? '');
      setMeals({
        morning: { ...initialEntry.meals.morning },
        lunch: { ...initialEntry.meals.lunch },
        afternoon: { ...initialEntry.meals.afternoon },
        night: { ...initialEntry.meals.night },
      });
      setIsRest(initialEntry.exercise.isRest);
      setActivitiesRaw(initialEntry.exercise.activities.join(', '));
      setExerciseNote(initialEntry.exercise.note ?? '');
    } else {
      setDate(defaultDate ?? getTodayIsoDate());
      setWeightRaw('');
      setWeightNote('');
      setSleepStart('');
      setSleepEnd('');
      setSleepNote('');
      setMeals(createEmptyMeals());
      setIsRest(false);
      setActivitiesRaw('');
      setExerciseNote('');
    }
  }, [open, initialEntry, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const liveSleepMinutes = useMemo(
    () => calculateSleepMinutes(sleepStart, sleepEnd),
    [sleepStart, sleepEnd],
  );

  if (!open) return null;

  const updateMealText = (key: MealKey, text: string) => {
    setMeals((prev) => ({
      ...prev,
      [key]: { ...prev[key], text, skipped: false },
    }));
  };

  const toggleMealSkipped = (key: MealKey) => {
    setMeals((prev) => {
      const nextSkipped = !prev[key].skipped;
      return {
        ...prev,
        [key]: {
          text: nextSkipped ? '' : prev[key].text,
          skipped: nextSkipped,
        },
      };
    });
  };

  const appendSuggestedActivity = (activity: string) => {
    setIsRest(false);
    const current = parseActivitiesInput(activitiesRaw);
    const exists = current.some(
      (item) => item.toLowerCase() === activity.toLowerCase(),
    );
    if (!exists) {
      setActivitiesRaw([...current, activity].join(', '));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!date) {
      setError('Escolha a data do registro.');
      return;
    }

    const parsedWeight = parseWeightInput(weightRaw);
    if (parsedWeight === 'invalid') {
      setError('Informe um peso válido em kg (ex.: 71,35).');
      return;
    }

    if ((sleepStart && !sleepEnd) || (!sleepStart && sleepEnd)) {
      setError('Preencha o horário de dormir e o de acordar (ou deixe ambos vazios).');
      return;
    }

    if (sleepStart && sleepEnd && liveSleepMinutes == null) {
      setError('Os horários de sono não podem ser iguais.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          date,
          weightKg: parsedWeight,
          weightNote,
          sleepStart,
          sleepEnd,
          sleepNote,
          meals,
          exercise: {
            isRest,
            activities: isRest ? [] : parseActivitiesInput(activitiesRaw),
            note: exerciseNote,
          },
        },
        initialEntry?.id,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar o registro.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="health-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="health-form-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              {initialEntry ? 'Editar registro de saúde' : 'Novo registro de saúde'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Todos os campos além da data são opcionais.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário"
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form
          id="health-entry-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-5 space-y-6"
        >
          {error ? (
            <div
              role="alert"
              className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)] font-medium"
            >
              {error}
            </div>
          ) : null}

          {/* Date */}
          <div className="space-y-1.5 max-w-xs">
            <label
              htmlFor="health-date"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]"
            >
              Data
            </label>
            <input
              id="health-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          {/* Weight */}
          <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Peso</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="health-weight"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Peso (kg)
                </label>
                <input
                  id="health-weight"
                  type="text"
                  inputMode="decimal"
                  placeholder="Ex.: 71,35"
                  value={weightRaw}
                  onChange={(e) => setWeightRaw(e.target.value)}
                  className={cn(INPUT_CLASS, 'font-tabular')}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="health-weight-note"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Observação (opcional)
                </label>
                <input
                  id="health-weight-note"
                  type="text"
                  placeholder="Ex.: pesei só à tarde"
                  value={weightNote}
                  onChange={(e) => setWeightNote(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </section>

          {/* Sleep */}
          <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Moon className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Sono</span>
              </div>
              {liveSleepMinutes != null ? (
                <span className="text-xs font-medium font-tabular rounded-full px-2.5 py-0.5 bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                  Duração: {formatSleepDuration(liveSleepMinutes)}
                </span>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="health-sleep-start"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Dormiu às
                </label>
                <input
                  id="health-sleep-start"
                  type="time"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  className={cn(INPUT_CLASS, 'font-tabular')}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="health-sleep-end"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Acordou às
                </label>
                <input
                  id="health-sleep-end"
                  type="time"
                  value={sleepEnd}
                  onChange={(e) => setSleepEnd(e.target.value)}
                  className={cn(INPUT_CLASS, 'font-tabular')}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="health-sleep-note"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Observação sobre o sono (opcional)
              </label>
              <input
                id="health-sleep-note"
                type="text"
                placeholder="Ex.: acordei algumas vezes, dormi mal"
                value={sleepNote}
                onChange={(e) => setSleepNote(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </section>

          {/* Meals */}
          <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Utensils className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Refeições</span>
            </div>
            <div className="space-y-3">
              {MEAL_LABELS.map((meal) => {
                const state = meals[meal.key];
                return (
                  <div key={meal.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`health-meal-${meal.key}`}
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        {meal.label}
                      </label>
                      <button
                        type="button"
                        id={`health-meal-skip-${meal.key}`}
                        aria-pressed={state.skipped}
                        onClick={() => toggleMealSkipped(meal.key)}
                        className={cn(
                          'px-2.5 py-0.5 rounded-full text-xs font-medium cursor-pointer border',
                          state.skipped
                            ? 'bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-950/70 dark:border-amber-700 dark:text-amber-200'
                            : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]',
                        )}
                      >
                        {state.skipped ? 'Pulada' : 'Pulei'}
                      </button>
                    </div>
                    <textarea
                      id={`health-meal-${meal.key}`}
                      rows={2}
                      disabled={state.skipped}
                      placeholder={
                        state.skipped ? 'Marcada como refeição pulada' : meal.placeholder
                      }
                      value={state.text}
                      onChange={(e) => updateMealText(meal.key, e.target.value)}
                      className={cn(
                        INPUT_CLASS,
                        'resize-none',
                        state.skipped && 'opacity-60 cursor-not-allowed',
                      )}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Exercise */}
          <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Dumbbell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Exercício</span>
              </div>

              <div className="inline-flex rounded-xl p-0.5 bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  id="health-exercise-active"
                  aria-pressed={!isRest}
                  onClick={() => setIsRest(false)}
                  className={cn(
                    'px-3 py-1 rounded-lg text-xs font-medium cursor-pointer',
                    !isRest
                      ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  Treinei
                </button>
                <button
                  type="button"
                  id="health-exercise-rest"
                  aria-pressed={isRest}
                  onClick={() => setIsRest(true)}
                  className={cn(
                    'px-3 py-1 rounded-lg text-xs font-medium cursor-pointer',
                    isRest
                      ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  Descanso
                </button>
              </div>
            </div>

            {!isRest ? (
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="health-activities"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Atividades (separe por vírgula)
                  </label>
                  <input
                    id="health-activities"
                    type="text"
                    placeholder="Ex.: Basquete, Natação (1000m), Força A"
                    value={activitiesRaw}
                    onChange={(e) => setActivitiesRaw(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                {recentActivities.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {recentActivities.map((act) => (
                      <button
                        key={act}
                        type="button"
                        onClick={() => appendSuggestedActivity(act)}
                        className="px-2.5 py-1 rounded-full text-xs bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        + {act}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label
                    htmlFor="health-exercise-note"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Observação do treino (opcional)
                  </label>
                  <input
                    id="health-exercise-note"
                    type="text"
                    placeholder="Ex.: músculos cansados, mas foi tranquilo"
                    value={exerciseNote}
                    onChange={(e) => setExerciseNote(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5">
                Dia marcado como descanso — entra corretamente na sua média semanal de exercícios.
              </p>
            )}
          </section>
        </form>

        {/* Footer */}
        <div className="px-5 py-4 safe-bottom border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 bg-[var(--surface-card)] shrink-0">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="health-entry-form"
            id="health-save-button"
            disabled={submitting}
          >
            {submitting
              ? 'Salvando...'
              : initialEntry
                ? 'Salvar alterações'
                : 'Salvar registro'}
          </Button>
        </div>
      </div>
    </div>
  );
}
