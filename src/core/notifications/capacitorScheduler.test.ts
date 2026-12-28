import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Appointment } from '@/core/types/entities';

const mocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => true),
  checkPermissions: vi.fn(async () => ({ display: 'granted' })),
  requestPermissions: vi.fn(async () => ({ display: 'granted' })),
  schedule: vi.fn<
    (opts: {
      notifications: Array<{ id: number; title: string; body: string }>;
    }) => Promise<{ notifications: Array<{ id: number }> }>
  >(async () => ({ notifications: [] })),
  getPending: vi.fn<
    () => Promise<{
      notifications: Array<{ id: number; extra?: Record<string, unknown> }>;
    }>
  >(async () => ({ notifications: [] })),
  cancel: vi.fn(async () => undefined),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: mocks.isNativePlatform,
  },
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: mocks.checkPermissions,
    requestPermissions: mocks.requestPermissions,
    schedule: mocks.schedule,
    getPending: mocks.getPending,
    cancel: mocks.cancel,
  },
}));

import {
  CapacitorNotificationScheduler,
  hashReminderToIntId,
} from './capacitorScheduler';
import { notificationScheduler } from './index';

function buildFutureAppointment(overrides: Partial<Appointment> = {}): Appointment {
  const futureDate = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const yyyy = futureDate.getFullYear();
  const mm = String(futureDate.getMonth() + 1).padStart(2, '0');
  const dd = String(futureDate.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;
  return {
    id: 'appt-1',
    title: 'Retorno na nutricionista',
    date: dateStr,
    time: '08:00',
    startAt: `${dateStr}T08:00:00`,
    notes: 'Levar exames',
    reminders: [
      { id: 'r1', type: 'day_before_at', atTime: '20:00', enabled: true },
      { id: 'r2', type: 'hours_before', offsetValue: 1, enabled: true },
    ],
    completed: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    syncStatus: 'local',
    schemaVersion: 1,
    ...overrides,
  };
}

describe('CapacitorNotificationScheduler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.checkPermissions.mockResolvedValue({ display: 'granted' });
    mocks.getPending.mockResolvedValue({ notifications: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gera IDs numéricos determinísticos positivos de 31 bits por compromisso e lembrete', () => {
    const id1 = hashReminderToIntId('appt-abc', 'rem-1');
    const id2 = hashReminderToIntId('appt-abc', 'rem-1');
    const id3 = hashReminderToIntId('appt-abc', 'rem-2');

    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
    expect(Number.isInteger(id1)).toBe(true);
    expect(id1).toBeGreaterThan(0);
    expect(id1).toBeLessThanOrEqual(2_147_483_000);
  });

  it('agenda múltiplos lembretes nativos para um compromisso futuro e cancela os anteriores', async () => {
    const scheduler = new CapacitorNotificationScheduler();
    const appt = buildFutureAppointment();

    mocks.getPending.mockResolvedValueOnce({
      notifications: [
        { id: 999, extra: { appointmentId: 'appt-1', reminderId: 'old' } },
      ],
    });

    const scheduled = await scheduler.scheduleForAppointment(appt);

    expect(scheduled).toHaveLength(2);
    expect(mocks.cancel).toHaveBeenCalledWith({
      notifications: [{ id: 999 }],
    });
    expect(mocks.schedule).toHaveBeenCalledTimes(1);
    const arg = mocks.schedule.mock.calls[0]?.[0];
    expect(arg?.notifications).toHaveLength(2);
    expect(arg?.notifications[0]?.title).toBe('Retorno na nutricionista');
  });

  it('não agenda lembretes quando compromisso está concluído', async () => {
    const scheduler = new CapacitorNotificationScheduler();
    const appt = buildFutureAppointment({ completed: true });

    const scheduled = await scheduler.scheduleForAppointment(appt);
    expect(scheduled).toEqual([]);
    expect(mocks.schedule).not.toHaveBeenCalled();
  });

  it('mapeia estados de permissão do Capacitor corretamente', async () => {
    mocks.checkPermissions.mockResolvedValueOnce({ display: 'prompt' });
    expect(await notificationScheduler.getPermission()).toBe('default');

    mocks.requestPermissions.mockResolvedValueOnce({ display: 'denied' });
    expect(await notificationScheduler.requestPermission()).toBe('denied');
  });
});
