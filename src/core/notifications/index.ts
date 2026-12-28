import { Capacitor } from '@capacitor/core';
import type { Appointment } from '@/core/types/entities';
import type {
  NotificationPermissionState,
  NotificationScheduler,
  ScheduledReminder,
} from './types';
import { capacitorNotificationScheduler } from './capacitorScheduler';
import { webNotificationScheduler } from './webScheduler';

export function isNativeNotificationPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function getActiveScheduler(): NotificationScheduler {
  return isNativeNotificationPlatform()
    ? capacitorNotificationScheduler
    : webNotificationScheduler;
}

export const notificationScheduler: NotificationScheduler = {
  isSupported(): boolean {
    return getActiveScheduler().isSupported();
  },
  getPermission(): Promise<NotificationPermissionState> {
    return getActiveScheduler().getPermission();
  },
  requestPermission(): Promise<NotificationPermissionState> {
    return getActiveScheduler().requestPermission();
  },
  scheduleForAppointment(
    appointment: Appointment,
  ): Promise<ScheduledReminder[]> {
    return getActiveScheduler().scheduleForAppointment(appointment);
  },
  cancelForAppointment(appointmentId: string): Promise<void> {
    return getActiveScheduler().cancelForAppointment(appointmentId);
  },
};

export * from './types';
