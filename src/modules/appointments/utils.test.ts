import { describe, expect, it } from 'vitest';
import type { Appointment } from '@/core/types/entities';
import {
  buildCalendarMonthGrid,
  computeAllReminderTriggers,
  computeReminderTriggerAt,
  formatReminderLabel,
} from './utils';

describe('Appointments utils', () => {
  it('computes multiple reminder trigger timestamps accurately across month/year boundaries', () => {
    const appt: Appointment = {
      id: 'a1',
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:00:00.000Z',
      syncStatus: 'local',
      schemaVersion: 1,
      title: 'Retorno na nutricionista',
      date: '2027-01-01',
      time: '08:00',
      startAt: '2027-01-01T08:00:00',
      notes: 'Levar resultado dos exames',
      reminders: [
        { id: 'r1', type: 'at_time', enabled: true },
        { id: 'r2', type: 'hours_before', offsetValue: 2, enabled: true },
        { id: 'r3', type: 'day_before_at', atTime: '20:00', enabled: true },
        { id: 'r4', type: 'minutes_before', offsetValue: 30, enabled: true },
        { id: 'r5', type: 'days_before', offsetValue: 2, enabled: false },
      ],
    };

    const dayBefore = computeReminderTriggerAt(
      appt.date,
      appt.time,
      appt.reminders[2],
    )!;
    expect(dayBefore.getFullYear()).toBe(2026);
    expect(dayBefore.getMonth()).toBe(11); // December
    expect(dayBefore.getDate()).toBe(31);
    expect(dayBefore.getHours()).toBe(20);
    expect(dayBefore.getMinutes()).toBe(0);

    const twoHours = computeReminderTriggerAt(
      appt.date,
      appt.time,
      appt.reminders[1],
    )!;
    expect(twoHours.getDate()).toBe(1);
    expect(twoHours.getHours()).toBe(6);

    const triggers = computeAllReminderTriggers(appt);
    // Disabled reminder r5 excluded; remaining 4 sorted chronologically
    expect(triggers.map((t) => t.reminderId)).toEqual(['r3', 'r2', 'r4', 'r1']);
    expect(triggers[0].body).toContain('Levar resultado dos exames');
  });

  it('formats reminder labels in clear Portuguese', () => {
    expect(formatReminderLabel({ id: '1', type: 'at_time', enabled: true })).toBe(
      'No horário',
    );
    expect(
      formatReminderLabel({
        id: '2',
        type: 'day_before_at',
        atTime: '19:30',
        enabled: true,
      }),
    ).toBe('Dia anterior às 19:30');
    expect(
      formatReminderLabel({
        id: '3',
        type: 'hours_before',
        offsetValue: 1,
        enabled: true,
      }),
    ).toBe('1 hora antes');
    expect(
      formatReminderLabel({
        id: '4',
        type: 'minutes_before',
        offsetValue: 30,
        enabled: true,
      }),
    ).toBe('30 minutos antes');
    expect(
      formatReminderLabel({
        id: '5',
        type: 'days_before',
        offsetValue: 3,
        enabled: true,
      }),
    ).toBe('3 dias antes');
  });

  it('builds a valid calendar month grid aligned to full weeks', () => {
    // January 2027 starts on Friday (weekday 5) and has 31 days -> 36 cells -> 6 rows = 42 cells
    const grid = buildCalendarMonthGrid(2027, 0, '2027-01-05');
    expect(grid.length % 7).toBe(0);
    expect(grid).toHaveLength(42);

    const target = grid.find((c) => c.isoDate === '2027-01-05');
    expect(target?.inCurrentMonth).toBe(true);
    expect(target?.isToday).toBe(true);
    expect(grid.filter((c) => c.inCurrentMonth)).toHaveLength(31);
  });
});
