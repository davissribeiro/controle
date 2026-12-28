import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Appointment } from '@/core/types/entities';
import { computeAllReminderTriggers } from '@/modules/appointments/utils';
import type {
  NotificationPermissionState,
  NotificationScheduler,
  ScheduledReminder,
} from './types';

export function hashReminderToIntId(
  appointmentId: string,
  reminderId: string,
): number {
  const key = `${appointmentId}:${reminderId}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Keep strictly positive 31-bit signed int for Android/iOS notification IDs
  return (hash >>> 0) % 2_147_483_000 + 1;
}

function mapCapacitorPermission(display: string): NotificationPermissionState {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  if (display === 'prompt' || display === 'prompt-with-rationale') {
    return 'default';
  }
  return 'unsupported';
}

export class CapacitorNotificationScheduler implements NotificationScheduler {
  private readonly scheduledIdsByAppointment = new Map<string, number[]>();

  isSupported(): boolean {
    return Capacitor.isNativePlatform();
  }

  async getPermission(): Promise<NotificationPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    try {
      const status = await LocalNotifications.checkPermissions();
      return mapCapacitorPermission(status.display);
    } catch {
      return 'unsupported';
    }
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    try {
      const status = await LocalNotifications.requestPermissions();
      return mapCapacitorPermission(status.display);
    } catch {
      return 'unsupported';
    }
  }

  async scheduleForAppointment(
    appointment: Appointment,
  ): Promise<ScheduledReminder[]> {
    await this.cancelForAppointment(appointment.id);
    if (!this.isSupported()) return [];
    if (appointment.completed || appointment.deletedAt) return [];

    const triggers = computeAllReminderTriggers(appointment);
    if (triggers.length === 0) return [];

    const permission = await this.getPermission();
    if (permission !== 'granted') return triggers;

    const nowMs = Date.now();
    const notifications = triggers
      .filter((r) => new Date(r.triggerAt).getTime() > nowMs)
      .map((reminder) => ({
        id: hashReminderToIntId(appointment.id, reminder.reminderId),
        title: reminder.title,
        body: reminder.body,
        schedule: {
          at: new Date(reminder.triggerAt),
          allowWhileIdle: true,
        },
        extra: {
          appointmentId: appointment.id,
          reminderId: reminder.reminderId,
        },
      }));

    if (notifications.length === 0) return triggers;

    await LocalNotifications.schedule({ notifications });
    this.scheduledIdsByAppointment.set(
      appointment.id,
      notifications.map((n) => n.id),
    );
    return triggers;
  }

  async cancelForAppointment(appointmentId: string): Promise<void> {
    if (!this.isSupported()) return;

    const idsToCancel = new Set<number>(
      this.scheduledIdsByAppointment.get(appointmentId) ?? [],
    );

    try {
      const pending = await LocalNotifications.getPending();
      for (const item of pending.notifications) {
        const extra = item.extra as { appointmentId?: string } | undefined;
        if (extra?.appointmentId === appointmentId) {
          idsToCancel.add(item.id);
        }
      }
    } catch {
      // Fall back to locally tracked notification IDs
    }

    if (idsToCancel.size > 0) {
      await LocalNotifications.cancel({
        notifications: [...idsToCancel].map((id) => ({ id })),
      });
    }
    this.scheduledIdsByAppointment.delete(appointmentId);
  }
}

export const capacitorNotificationScheduler =
  new CapacitorNotificationScheduler();
