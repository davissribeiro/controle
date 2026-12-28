import { openControleDB } from '@/core/storage/db';
import { createRepository } from '@/core/storage/repository';
import type { HealthEntry } from '@/core/types/entities';
import { calculateSleepMinutes } from './utils';

const baseRepo = createRepository('health_entries');

export type SaveHealthEntryInput = {
  date: string;
  weightKg?: number | null;
  weightNote?: string;
  sleepStart?: string;
  sleepEnd?: string;
  sleepNote?: string;
  meals: HealthEntry['meals'];
  exercise: HealthEntry['exercise'];
};

export const healthRepository = {
  async listSortedDesc(): Promise<HealthEntry[]> {
    const items = await baseRepo.list();
    return items.sort((a, b) => b.date.localeCompare(a.date));
  },

  async getByDate(date: string): Promise<HealthEntry | null> {
    const db = await openControleDB();
    const record = await db.getFromIndex('health_entries', 'by_date', date);
    if (!record || record.deletedAt) return null;
    return record;
  },

  async save(
    input: SaveHealthEntryInput,
    editingId?: string,
  ): Promise<HealthEntry> {
    const db = await openControleDB();
    const sleepMinutes = calculateSleepMinutes(input.sleepStart, input.sleepEnd);

    const payload = {
      date: input.date,
      weightKg: input.weightKg ?? null,
      weightNote: input.weightNote?.trim() || undefined,
      sleepStart: input.sleepStart?.trim() || undefined,
      sleepEnd: input.sleepEnd?.trim() || undefined,
      sleepMinutes,
      sleepNote: input.sleepNote?.trim() || undefined,
      meals: input.meals,
      exercise: {
        isRest: input.exercise.isRest,
        activities: input.exercise.isRest ? [] : input.exercise.activities,
        note: input.exercise.note?.trim() || undefined,
      },
    };

    // If editing an existing record and moving date, ensure uniqueness
    if (editingId) {
      const existingByDate = await db.getFromIndex(
        'health_entries',
        'by_date',
        input.date,
      );
      if (existingByDate && existingByDate.id !== editingId) {
        if (!existingByDate.deletedAt) {
          throw new Error(
            'Já existe um registro para esta data. Edite o dia existente ou escolha outra data.',
          );
        }
        await db.delete('health_entries', existingByDate.id);
      }

      const updated = await baseRepo.update(editingId, payload);
      if (updated) return updated;
    }

    // Check existing entry on same date (active or soft-deleted)
    const existing = await db.getFromIndex('health_entries', 'by_date', input.date);
    if (existing) {
      return baseRepo.upsert({
        ...existing,
        ...payload,
        deletedAt: null,
      });
    }

    return baseRepo.create(payload);
  },

  async remove(id: string): Promise<boolean> {
    return baseRepo.softDelete(id);
  },

  async count(): Promise<number> {
    return baseRepo.count();
  },
};
