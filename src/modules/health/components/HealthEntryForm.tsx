import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Dumbbell, Moon, Scale, Utensils } from 'lucide-react';
import type { HealthEntry } from '@/core/types/entities';
import { Button, cn } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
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

function serializeHealthState(data: {
  date: string;
  weightRaw: string;
  weightNote: string;
  sleepStart: string;
  sleepEnd: string;
  sleepNote: string;
  meals: ReturnType<typeof createEmptyMeals>;
  isRest: boolean;
  activitiesRaw: string;
  exerciseNote: string;
}): string {
  return JSON.stringify(data);
}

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
  const [initialSnapshot, setInitialSnapshot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialEntry) {
      const nextWeight =
        initialEntry.weightKg != null
          ? String(initialEntry.weightKg).replace('.', ',')
          : '';
      const nextMeals = {
        morning: { ...initialEntry.meals.morning },
        lunch: { ...initialEntry.meals.lunch },
        afternoon: { ...initialEntry.meals.afternoon },
        night: { ...initialEntry.meals.night },
      };
      const nextActs = initialEntry.exercise.activities.join(', ');
      setDate(initialEntry.date);
      setWeightRaw(nextWeight);
      setWeightNote(initialEntry.weightNote ?? '');
      setSleepStart(initialEntry.sleepStart ?? '');
      setSleepEnd(initialEntry.sleepEnd ?? '');
      setSleepNote(initialEntry.sleepNote ?? '');
      setMeals(nextMeals);
      setIsRest(initialEntry.exercise.isRest);
      setActivitiesRaw(nextActs);
      setExerciseNote(initialEntry.exercise.note ?? '');
      setInitialSnapshot(
        serializeHealthState({
          date: initialEntry.date,
          weightRaw: nextWeight,
          weightNote: initialEntry.weightNote ?? '',
          sleepStart: initialEntry.sleepStart ?? '',
          sleepEnd: initialEntry.sleepEnd ?? '',
          sleepNote: initialEntry.sleepNote ?? '',
          meals: nextMeals,
          isRest: initialEntry.exercise.isRest,
          activitiesRaw: nextActs,
          exerciseNote: initialEntry.exercise.note ?? '',
        }),
      );
    } else {
      const d = defaultDate ?? getTodayIsoDate();
      const emptyMeals = createEmptyMeals();
      setDate(d);
      setWeightRaw('');
      setWeightNote('');
      setSleepStart('');
      setSleepEnd('');
      setSleepNote('');
      setMeals(emptyMeals);
      setIsRest(false);
      setActivitiesRaw('');
      setExerciseNote('');
      setInitialSnapshot(
        serializeHealthState({
          date: d,
          weightRaw: '',
          weightNote: '',
          sleepStart: '',
          sleepEnd: '',
          sleepNote: '',
          meals: emptyMeals,
          isRest: false,
          activitiesRaw: '',
          exerciseNote: '',
        }),
      );
    }
  }, [open, initialEntry, defaultDate]);

  const liveSleepMinutes = useMemo(
    () => calculateSleepMinutes(sleepStart, sleepEnd),
    [sleepStart, sleepEnd],
  );

  const isDirty = useMemo(
    () =>
      open &&
      initialSnapshot !== '' &&
      serializeHealthState({
        date,
        weightRaw,
        weightNote,
        sleepStart,
        sleepEnd,
        sleepNote,
        meals,
        isRest,
        activitiesRaw,
        exerciseNote,
      }) !== initialSnapshot,
    [
      open,
      initialSnapshot,
      date,
      weightRaw,
      weightNote,
      sleepStart,
      sleepEnd,
      sleepNote,
      meals,
      isRest,
      activitiesRaw,
      exerciseNote,
    ],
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
      setError('Informe um peso válido em kg (ex.: 70,00).');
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
    <Modal
      open={open}
      onClose={onClose}
      title={initialEntry ? 'Editar registro de saúde' : 'Novo registro de saúde'}
      subtitle="Todos os campos além da data são opcionais."
      titleId="health-form-title"
      isDirty={isDirty}
      maxWidthClass="sm:max-w-2xl"
      bodyClassName="px-5 py-5"
      footer={
        <div className="flex items-center justify-end gap-2">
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
      }
    >
        <form
          id="health-entry-form"
          onSubmit={handleSubmit}
          className="space-y-6"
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
                  placeholder="Ex.: 70,00"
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
                  placeholder="Ex.: observação opcional"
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
                placeholder="Ex.: qualidade da noite"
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
                    Atividades (separe por vírgula, +, / ou &quot;e&quot;)
                  </label>
                  <input
                    id="health-activities"
                    type="text"
                    placeholder="Ex.: Caminhada, Musculação, Corrida"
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
                    placeholder="Ex.: duração, intensidade ou sensação"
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
    </Modal>
  );
}
