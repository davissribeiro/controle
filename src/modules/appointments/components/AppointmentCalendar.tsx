import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Appointment } from '@/core/types/entities';
import { Button, Card, cn } from '@/components/ui/primitives';
import {
  buildCalendarMonthGrid,
  formatMonthTitlePtBr,
  WEEKDAY_LABELS,
} from '../utils';

interface AppointmentCalendarProps {
  year: number;
  monthIndex: number;
  selectedDate: string;
  appointments: Appointment[];
  onChangeMonth: (year: number, monthIndex: number) => void;
  onSelectDate: (isoDate: string) => void;
  onJumpToday: () => void;
}

export function AppointmentCalendar({
  year,
  monthIndex,
  selectedDate,
  appointments,
  onChangeMonth,
  onSelectDate,
  onJumpToday,
}: AppointmentCalendarProps) {
  const cells = useMemo(
    () => buildCalendarMonthGrid(year, monthIndex),
    [year, monthIndex],
  );

  const countByDate = useMemo(() => {
    const map = new Map<string, { pending: number; completed: number }>();
    for (const appt of appointments) {
      const current = map.get(appt.date) ?? { pending: 0, completed: 0 };
      if (appt.completed) current.completed += 1;
      else current.pending += 1;
      map.set(appt.date, current);
    }
    return map;
  }, [appointments]);

  const goPrevMonth = () => {
    if (monthIndex === 0) onChangeMonth(year - 1, 11);
    else onChangeMonth(year, monthIndex - 1);
  };

  const goNextMonth = () => {
    if (monthIndex === 11) onChangeMonth(year + 1, 0);
    else onChangeMonth(year, monthIndex + 1);
  };

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {formatMonthTitlePtBr(year, monthIndex)}
        </h2>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            id="calendar-today-btn"
            onClick={onJumpToday}
          >
            Hoje
          </Button>
          <button
            type="button"
            id="calendar-prev-month"
            aria-label="Mês anterior"
            onClick={goPrevMonth}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            id="calendar-next-month"
            aria-label="Próximo mês"
            onClick={goNextMonth}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map((day) => (
          <div
            key={day}
            className="py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
          >
            {day}
          </div>
        ))}

        {cells.map((cell) => {
          const stats = countByDate.get(cell.isoDate);
          const total = (stats?.pending ?? 0) + (stats?.completed ?? 0);
          const isSelected = cell.isoDate === selectedDate;

          return (
            <button
              key={cell.isoDate}
              type="button"
              id={`calendar-day-${cell.isoDate}`}
              aria-label={`${cell.isoDate}${total > 0 ? `, ${total} compromissos` : ''}`}
              aria-pressed={isSelected}
              onClick={() => onSelectDate(cell.isoDate)}
              className={cn(
                'relative h-12 sm:h-14 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer border text-sm font-tabular',
                isSelected
                  ? 'bg-sky-50 border-sky-500 text-sky-900 font-semibold dark:bg-sky-950/70 dark:border-sky-400 dark:text-sky-100'
                  : cell.isToday
                    ? 'bg-[var(--accent-soft)] border-transparent text-[var(--accent-soft-fg)] font-semibold'
                    : cell.inCurrentMonth
                      ? 'bg-transparent border-transparent text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                      : 'bg-transparent border-transparent text-[var(--text-muted)] opacity-45 hover:bg-[var(--surface-subtle)]',
              )}
            >
              <span>{cell.day}</span>
              {total > 0 ? (
                <span className="flex items-center gap-0.5" aria-hidden="true">
                  {stats && stats.pending > 0 ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-600 dark:bg-sky-400" />
                  ) : null}
                  {stats && stats.completed > 0 ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] opacity-70" />
                  ) : null}
                  {total > 1 ? (
                    <span className="text-[9px] leading-none text-[var(--text-muted)] ml-0.5">
                      {total}
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="h-1.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
