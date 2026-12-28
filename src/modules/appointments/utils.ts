import type {
  Appointment,
  AppointmentReminder,
  ReminderRuleType,
} from '@/core/types/entities';
import type { ScheduledReminder } from '@/core/notifications/types';
import { createId } from '@/core/storage/repository';

export interface ReminderPreset {
  key: string;
  label: string;
  rule: Omit<AppointmentReminder, 'id' | 'enabled'>;
}

export const REMINDER_PRESETS: ReminderPreset[] = [
  {
    key: 'at_time',
    label: 'No horário do compromisso',
    rule: { type: 'at_time' },
  },
  {
    key: 'min_30',
    label: '30 minutos antes',
    rule: { type: 'minutes_before', offsetValue: 30 },
  },
  {
    key: 'hour_1',
    label: '1 hora antes',
    rule: { type: 'hours_before', offsetValue: 1 },
  },
  {
    key: 'hour_2',
    label: '2 horas antes',
    rule: { type: 'hours_before', offsetValue: 2 },
  },
  {
    key: 'day_before_20',
    label: 'Dia anterior às 20:00',
    rule: { type: 'day_before_at', atTime: '20:00' },
  },
  {
    key: 'days_1',
    label: '1 dia antes (mesmo horário)',
    rule: { type: 'days_before', offsetValue: 1 },
  },
  {
    key: 'days_7',
    label: '1 semana antes',
    rule: { type: 'days_before', offsetValue: 7 },
  },
];

export const REMINDER_TYPE_OPTIONS: Array<{
  value: ReminderRuleType;
  label: string;
}> = [
  { value: 'day_before_at', label: 'Dia anterior às...' },
  { value: 'minutes_before', label: 'Minutos antes' },
  { value: 'hours_before', label: 'Horas antes' },
  { value: 'days_before', label: 'Dias antes' },
  { value: 'at_time', label: 'No horário' },
];

export const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function toIsoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoDate(): string {
  return toIsoDateLocal(new Date());
}

export function buildStartAt(date: string, time: string): string {
  const safeTime = time.trim() || '09:00';
  return `${date}T${safeTime}:00`;
}

export function parseAppointmentDateTime(
  date: string,
  time: string,
): Date | null {
  const dateMatch = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = (time.trim() || '09:00').match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  const parsed = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function createReminderFromRule(
  rule: Omit<AppointmentReminder, 'id' | 'enabled'>,
): AppointmentReminder {
  return {
    id: createId(),
    enabled: true,
    ...rule,
  };
}

export function reminderRuleKey(
  rule: Pick<AppointmentReminder, 'type' | 'offsetValue' | 'atTime'>,
): string {
  if (rule.type === 'at_time') return 'at_time';
  if (rule.type === 'day_before_at') return `day_before_at:${rule.atTime ?? '20:00'}`;
  return `${rule.type}:${rule.offsetValue ?? 0}`;
}

export function formatReminderLabel(reminder: AppointmentReminder): string {
  switch (reminder.type) {
    case 'at_time':
      return 'No horário';
    case 'minutes_before': {
      const val = reminder.offsetValue ?? 30;
      return `${val} ${val === 1 ? 'minuto' : 'minutos'} antes`;
    }
    case 'hours_before': {
      const val = reminder.offsetValue ?? 1;
      return `${val} ${val === 1 ? 'hora' : 'horas'} antes`;
    }
    case 'days_before': {
      const val = reminder.offsetValue ?? 1;
      return `${val} ${val === 1 ? 'dia' : 'dias'} antes`;
    }
    case 'day_before_at':
      return `Dia anterior às ${reminder.atTime || '20:00'}`;
    default:
      return 'Lembrete';
  }
}

export function computeReminderTriggerAt(
  date: string,
  time: string,
  reminder: AppointmentReminder,
): Date | null {
  if (!reminder.enabled) return null;
  const base = parseAppointmentDateTime(date, time);
  if (!base) return null;

  const trigger = new Date(base.getTime());

  switch (reminder.type) {
    case 'at_time':
      return trigger;
    case 'minutes_before': {
      const offset = Number(reminder.offsetValue ?? 0);
      if (!Number.isFinite(offset) || offset < 0) return null;
      trigger.setMinutes(trigger.getMinutes() - offset);
      return trigger;
    }
    case 'hours_before': {
      const offset = Number(reminder.offsetValue ?? 0);
      if (!Number.isFinite(offset) || offset < 0) return null;
      trigger.setMinutes(trigger.getMinutes() - offset * 60);
      return trigger;
    }
    case 'days_before': {
      const offset = Number(reminder.offsetValue ?? 0);
      if (!Number.isFinite(offset) || offset < 0) return null;
      trigger.setDate(trigger.getDate() - offset);
      return trigger;
    }
    case 'day_before_at': {
      const timeMatch = (reminder.atTime ?? '20:00')
        .trim()
        .match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
      if (!timeMatch) return null;
      trigger.setDate(trigger.getDate() - 1);
      trigger.setHours(Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
      return trigger;
    }
    default:
      return null;
  }
}

export function formatTriggerDateTimePtBr(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function computeAllReminderTriggers(
  appointment: Appointment,
): ScheduledReminder[] {
  const results: Array<{ ms: number; item: ScheduledReminder }> = [];

  for (const reminder of appointment.reminders) {
    if (!reminder.enabled) continue;
    const triggerDate = computeReminderTriggerAt(
      appointment.date,
      appointment.time,
      reminder,
    );
    if (!triggerDate) continue;

    const timeNote = `${appointment.date.split('-').reverse().join('/')} às ${appointment.time}`;
    const body = appointment.notes
      ? `${timeNote} — ${appointment.notes}`
      : timeNote;

    results.push({
      ms: triggerDate.getTime(),
      item: {
        reminderId: reminder.id,
        appointmentId: appointment.id,
        triggerAt: triggerDate.toISOString(),
        title: appointment.title,
        body,
      },
    });
  }

  return results.sort((a, b) => a.ms - b.ms).map((entry) => entry.item);
}

export interface CalendarCell {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function buildCalendarMonthGrid(
  year: number,
  monthIndex: number,
  todayIso: string = getTodayIsoDate(),
): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(year, monthIndex, 1 - startWeekday + i);
    const isoDate = toIsoDateLocal(cellDate);
    cells.push({
      isoDate,
      day: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
      isToday: isoDate === todayIso,
    });
  }
  return cells;
}

export function formatMonthTitlePtBr(year: number, monthIndex: number): string {
  const raw = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, monthIndex, 1));
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatAppointmentDatePtBr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const raw = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(new Date(y, (m || 1) - 1, d || 1));
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatAppointmentShortDatePtBr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: y !== new Date().getFullYear() ? 'numeric' : undefined,
  })
    .format(new Date(y, (m || 1) - 1, d || 1))
    .replace(/\./g, '');
}

export function isPastAppointment(
  appointment: Appointment,
  now: Date = new Date(),
): boolean {
  const dt = parseAppointmentDateTime(appointment.date, appointment.time);
  return dt ? dt.getTime() < now.getTime() : false;
}
