import type { Appointment } from '@/core/types/entities';

export type NotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export interface ScheduledReminder {
  reminderId: string;
  appointmentId: string;
  triggerAt: string;
  title: string;
  body: string;
}

export interface NotificationScheduler {
  isSupported(): boolean;
  getPermission(): Promise<NotificationPermissionState>;
  requestPermission(): Promise<NotificationPermissionState>;
  scheduleForAppointment(appointment: Appointment): Promise<ScheduledReminder[]>;
  cancelForAppointment(appointmentId: string): Promise<void>;
}

/**
 * Default safe scheduler before Web Notifications (Etapa 3) and Capacitor
 * Local Notifications (Etapa 10) are attached.
 */
export class NoopNotificationScheduler implements NotificationScheduler {
  isSupported(): boolean {
    return false;
  }

  async getPermission(): Promise<NotificationPermissionState> {
    return 'unsupported';
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    return 'unsupported';
  }

  async scheduleForAppointment(): Promise<ScheduledReminder[]> {
    return [];
  }

  async cancelForAppointment(): Promise<void> {
    // No-op
  }
}

export const defaultNotificationScheduler: NotificationScheduler =
  new NoopNotificationScheduler();
