import type {
  NotificationPermissionState,
  NotificationScheduler,
  ScheduledReminder,
} from './types';
import type { Appointment } from '@/core/types/entities';
import { computeAllReminderTriggers } from '@/modules/appointments/utils';

const MAX_TIMEOUT_MS = 2_147_483_647; // ~24.8 days safe limit for setTimeout

/**
 * Browser Notification API implementation of NotificationScheduler.
 * Fires local notifications while the web app tab is open.
 * Will be paired with Capacitor Local Notifications in Etapa 10 for background alerts.
 */
export class WebNotificationScheduler implements NotificationScheduler {
  private readonly timers = new Map<string, number[]>();

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  async getPermission(): Promise<NotificationPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    return window.Notification.permission as NotificationPermissionState;
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    const result = await window.Notification.requestPermission();
    return result as NotificationPermissionState;
  }

  async scheduleForAppointment(
    appointment: Appointment,
  ): Promise<ScheduledReminder[]> {
    await this.cancelForAppointment(appointment.id);
    if (appointment.completed || appointment.deletedAt) return [];

    const triggers = computeAllReminderTriggers(appointment);
    const permission = await this.getPermission();
    if (permission !== 'granted') return triggers;

    const nowMs = Date.now();
    const timerIds: number[] = [];

    for (const reminder of triggers) {
      const delay = new Date(reminder.triggerAt).getTime() - nowMs;
      if (delay <= 0 || delay > MAX_TIMEOUT_MS) continue;

      const id = window.setTimeout(() => {
        try {
          new window.Notification(reminder.title, {
            body: reminder.body,
            tag: `${reminder.appointmentId}:${reminder.reminderId}`,
          });
        } catch {
          // Ignore browser restrictions on foreground notifications
        }
      }, delay);

      timerIds.push(id);
    }

    if (timerIds.length > 0) {
      this.timers.set(appointment.id, timerIds);
    }
    return triggers;
  }

  async cancelForAppointment(appointmentId: string): Promise<void> {
    const existing = this.timers.get(appointmentId);
    if (!existing) return;
    for (const timerId of existing) {
      window.clearTimeout(timerId);
    }
    this.timers.delete(appointmentId);
  }
}

export const webNotificationScheduler = new WebNotificationScheduler();
