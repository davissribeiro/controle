import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import type {
  Appointment,
  AppointmentReminder,
  ReminderRuleType,
} from '@/core/types/entities';
import { Button, cn } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import {
  computeReminderTriggerAt,
  createReminderFromRule,
  formatReminderLabel,
  formatTriggerDateTimePtBr,
  getTodayIsoDate,
  REMINDER_PRESETS,
  REMINDER_TYPE_OPTIONS,
  reminderRuleKey,
} from '../utils';
import type { SaveAppointmentInput } from '../repository';

interface AppointmentFormProps {
  open: boolean;
  initialAppointment?: Appointment | null;
  defaultDate?: string;
  onClose: () => void;
  onSave: (input: SaveAppointmentInput, editingId?: string) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

function serializeAppointmentState(
  title: string,
  date: string,
  time: string,
  notes: string,
  reminders: AppointmentReminder[],
): string {
  return JSON.stringify({
    title,
    date,
    time,
    notes,
    reminders: reminders.map((r) => reminderRuleKey(r)).sort(),
  });
}

export function AppointmentForm({
  open,
  initialAppointment,
  defaultDate,
  onClose,
  onSave,
}: AppointmentFormProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [time, setTime] = useState('08:00');
  const [notes, setNotes] = useState('');
  const [reminders, setReminders] = useState<AppointmentReminder[]>([]);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  // Custom reminder builder state
  const [customType, setCustomType] =
    useState<ReminderRuleType>('day_before_at');
  const [customOffset, setCustomOffset] = useState('3');
  const [customAtTime, setCustomAtTime] = useState('19:00');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialAppointment) {
      const nextReminders = initialAppointment.reminders.map((r) => ({ ...r }));
      setTitle(initialAppointment.title);
      setDate(initialAppointment.date);
      setTime(initialAppointment.time);
      setNotes(initialAppointment.notes ?? '');
      setReminders(nextReminders);
      setInitialSnapshot(
        serializeAppointmentState(
          initialAppointment.title,
          initialAppointment.date,
          initialAppointment.time,
          initialAppointment.notes ?? '',
          nextReminders,
        ),
      );
    } else {
      const d = defaultDate ?? getTodayIsoDate();
      setTitle('');
      setDate(d);
      setTime('09:00');
      setNotes('');
      setReminders([]);
      setInitialSnapshot(serializeAppointmentState('', d, '09:00', '', []));
    }
  }, [open, initialAppointment, defaultDate]);

  const activeKeys = useMemo(
    () => new Set(reminders.map((r) => reminderRuleKey(r))),
    [reminders],
  );

  const isDirty = useMemo(
    () =>
      open &&
      initialSnapshot !== '' &&
      serializeAppointmentState(title, date, time, notes, reminders) !==
        initialSnapshot,
    [open, initialSnapshot, title, date, time, notes, reminders],
  );

  if (!open) return null;

  const togglePreset = (presetIndex: number) => {
    const preset = REMINDER_PRESETS[presetIndex];
    const key = reminderRuleKey(preset.rule);
    setReminders((prev) => {
      if (prev.some((r) => reminderRuleKey(r) === key)) {
        return prev.filter((r) => reminderRuleKey(r) !== key);
      }
      return [...prev, createReminderFromRule(preset.rule)];
    });
  };

  const addCustomReminder = () => {
    let newRule: Omit<AppointmentReminder, 'id' | 'enabled'>;
    if (customType === 'at_time') {
      newRule = { type: 'at_time' };
    } else if (customType === 'day_before_at') {
      if (!/^([01]?\d|2[0-3]):([0-5]\d)$/.test(customAtTime)) {
        setError('Informe um horário válido para o lembrete (ex.: 19:00).');
        return;
      }
      newRule = { type: 'day_before_at', atTime: customAtTime };
    } else {
      const parsed = Math.max(1, Math.round(Number(customOffset)));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setError('Informe um número válido maior que zero para o lembrete.');
        return;
      }
      newRule = { type: customType, offsetValue: parsed };
    }

    const key = reminderRuleKey(newRule);
    if (activeKeys.has(key)) {
      setError('Este lembrete já está selecionado.');
      return;
    }

    setError(null);
    setReminders((prev) => [...prev, createReminderFromRule(newRule)]);
  };

  const removeReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Informe o título do compromisso.');
      return;
    }
    if (!date) {
      setError('Escolha a data do compromisso.');
      return;
    }
    if (!time) {
      setError('Informe o horário do compromisso.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          title,
          date,
          time,
          notes,
          reminders,
          completed: initialAppointment?.completed ?? false,
        },
        initialAppointment?.id,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar o compromisso.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialAppointment ? 'Editar compromisso' : 'Novo compromisso'}
      subtitle="Defina observações e combine quantos lembretes quiser."
      titleId="appointment-form-title"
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
            form="appointment-form"
            id="appt-save-button"
            disabled={submitting}
          >
            {submitting
              ? 'Salvando...'
              : initialAppointment
                ? 'Salvar alterações'
                : 'Salvar compromisso'}
          </Button>
        </div>
      }
    >
      <form id="appointment-form" onSubmit={handleSubmit} className="space-y-5">
        {error ? (
          <div
            role="alert"
            className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)] font-medium"
          >
            {error}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="appt-title"
            className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]"
          >
            Título
          </label>
          <input
            id="appt-title"
            type="text"
            required
            placeholder="Ex.: Consulta, reunião ou evento"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="appt-date"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Data
            </label>
            <input
              id="appt-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={cn(INPUT_CLASS, 'font-tabular')}
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="appt-time"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Horário
            </label>
            <input
              id="appt-time"
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={cn(INPUT_CLASS, 'font-tabular')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="appt-notes"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Observações (opcional)
          </label>
          <textarea
            id="appt-notes"
            rows={2}
            placeholder="Ex.: Detalhes, endereço ou itens para lembrar"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={cn(INPUT_CLASS, 'resize-none')}
          />
        </div>

        {/* Reminders */}
        <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>Lembretes (pode escolher mais de um)</span>
          </div>

            <div className="flex flex-wrap gap-2">
              {REMINDER_PRESETS.map((preset, idx) => {
                const selected = activeKeys.has(reminderRuleKey(preset.rule));
                return (
                  <button
                    key={preset.key}
                    type="button"
                    id={`appt-preset-${preset.key}`}
                    aria-pressed={selected}
                    onClick={() => togglePreset(idx)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer',
                      selected
                        ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-950/70 dark:border-sky-700 dark:text-sky-200'
                        : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom reminder builder */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 space-y-2.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Adicionar lembrete personalizado
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  id="appt-custom-type"
                  aria-label="Tipo de lembrete personalizado"
                  value={customType}
                  onChange={(e) =>
                    setCustomType(e.target.value as ReminderRuleType)
                  }
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {REMINDER_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {customType === 'day_before_at' ? (
                  <input
                    id="appt-custom-time"
                    type="time"
                    aria-label="Horário do lembrete no dia anterior"
                    value={customAtTime}
                    onChange={(e) => setCustomAtTime(e.target.value)}
                    className="sm:w-32 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm font-tabular text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                ) : customType !== 'at_time' ? (
                  <input
                    id="appt-custom-offset"
                    type="number"
                    min={1}
                    max={365}
                    aria-label="Quantidade antes do compromisso"
                    value={customOffset}
                    onChange={(e) => setCustomOffset(e.target.value)}
                    className="sm:w-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm font-tabular text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                ) : null}

                <Button
                  variant="secondary"
                  size="md"
                  id="appt-add-custom-reminder"
                  onClick={addCustomReminder}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Adicionar</span>
                </Button>
              </div>
            </div>

            {/* Selected reminders list with live trigger preview */}
            {reminders.length > 0 ? (
              <ul className="space-y-1.5" aria-label="Lembretes selecionados">
                {reminders.map((reminder) => {
                  const triggerDate = computeReminderTriggerAt(date, time, reminder);
                  return (
                    <li
                      key={reminder.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)]">
                          {formatReminderLabel(reminder)}
                        </p>
                        {triggerDate ? (
                          <p className="text-xs text-[var(--text-muted)] font-tabular">
                            Avisará em {formatTriggerDateTimePtBr(triggerDate)}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        aria-label={`Remover lembrete ${formatReminderLabel(reminder)}`}
                        onClick={() => removeReminder(reminder.id)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger-primary)] hover:bg-[var(--danger-soft)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Nenhum lembrete selecionado para este compromisso.
              </p>
            )}
          </section>
        </form>
    </Modal>
  );
}
