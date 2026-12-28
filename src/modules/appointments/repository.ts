import { createRepository } from '@/core/storage/repository';
import { webNotificationScheduler } from '@/core/notifications/webScheduler';
import type { Appointment, AppointmentReminder } from '@/core/types/entities';
import { buildStartAt } from './utils';

const baseRepo = createRepository('appointments');

export interface SaveAppointmentInput {
  title: string;
  date: string;
  time: string;
  notes?: string;
  reminders: AppointmentReminder[];
  completed?: boolean;
}

export const appointmentsRepository = {
  async listSortedAsc(): Promise<Appointment[]> {
    const items = await baseRepo.list();
    return items.sort((a, b) => a.startAt.localeCompare(b.startAt));
  },

  async save(
    input: SaveAppointmentInput,
    editingId?: string,
  ): Promise<Appointment> {
    const payload = {
      title: input.title.trim(),
      date: input.date,
      time: input.time.trim() || '09:00',
      startAt: buildStartAt(input.date, input.time),
      notes: input.notes?.trim() || undefined,
      reminders: input.reminders,
      completed: input.completed ?? false,
    };

    let saved: Appointment;
    if (editingId) {
      const updated = await baseRepo.update(editingId, payload);
      saved = updated ?? (await baseRepo.create(payload));
    } else {
      saved = await baseRepo.create(payload);
    }

    await webNotificationScheduler.scheduleForAppointment(saved);
    return saved;
  },

  async toggleCompleted(id: string): Promise<Appointment | null> {
    const existing = await baseRepo.getById(id);
    if (!existing) return null;
    const updated = await baseRepo.update(id, {
      completed: !existing.completed,
    });
    if (updated) {
      await webNotificationScheduler.scheduleForAppointment(updated);
    }
    return updated;
  },

  async remove(id: string): Promise<boolean> {
    const ok = await baseRepo.softDelete(id);
    await webNotificationScheduler.cancelForAppointment(id);
    return ok;
  },

  async syncReminders(appointments: Appointment[]): Promise<void> {
    for (const appt of appointments) {
      await webNotificationScheduler.scheduleForAppointment(appt);
    }
  },
};
