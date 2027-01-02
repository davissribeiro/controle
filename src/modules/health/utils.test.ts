import { describe, expect, it } from 'vitest';
import type { HealthEntry } from '@/core/types/entities';
import {
  buildSleepSeries,
  buildWeightSeries,
  calculateSleepMinutes,
  computeHealthStats,
  createEmptyMeals,
  filterEntriesByPeriod,
  formatSleepDuration,
  getMissingHealthFields,
  parseActivitiesInput,
  parseWeightInput,
} from './utils';

function makeEntry(overrides: Partial<HealthEntry> & { date: string }): HealthEntry {
  return {
    id: `id-${overrides.date}`,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    schemaVersion: 1,
    weightKg: null,
    meals: createEmptyMeals(),
    exercise: { isRest: false, activities: [] },
    ...overrides,
  };
}

describe('Health utils', () => {
  it('calculates sleep duration including overnight spans', () => {
    expect(calculateSleepMinutes('01:00', '07:00')).toBe(360);
    expect(calculateSleepMinutes('01:30', '09:20')).toBe(470);
    expect(calculateSleepMinutes('23:30', '07:00')).toBe(450);
    expect(calculateSleepMinutes('08:00', '08:00')).toBeNull();
    expect(calculateSleepMinutes('01:00', '')).toBeNull();
    expect(calculateSleepMinutes('25:00', '07:00')).toBeNull();
  });

  it('formats sleep durations cleanly in Portuguese', () => {
    expect(formatSleepDuration(360)).toBe('6h');
    expect(formatSleepDuration(470)).toBe('7h50');
    expect(formatSleepDuration(null)).toBe('—');
  });

  it('parses decimal weights with comma, dot, or kg suffix', () => {
    expect(parseWeightInput('71,35')).toBe(71.35);
    expect(parseWeightInput('72.2 kg')).toBe(72.2);
    expect(parseWeightInput('  ')).toBeNull();
    expect(parseWeightInput('-10')).toBe('invalid');
    expect(parseWeightInput('abc')).toBe('invalid');
  });

  it('splits activity lists cleanly', () => {
    expect(parseActivitiesInput('Basquete, Natação (1000m); Corrida')).toEqual([
      'Basquete',
      'Natação (1000m)',
      'Corrida',
    ]);
  });

  it('computes skipped meals, exercise weekly average, streaks, and extremes', () => {
    const entries: HealthEntry[] = [
      makeEntry({
        date: '2026-12-01',
        weightKg: 70.0,
        sleepStart: '01:00',
        sleepEnd: '07:00',
        sleepMinutes: 360,
        meals: {
          ...createEmptyMeals(),
          morning: { text: '', skipped: true },
        },
        exercise: { isRest: false, activities: ['Natação', 'Basquete'] },
      }),
      makeEntry({
        date: '2026-12-02',
        weightKg: 70.5,
        sleepStart: '00:30',
        sleepEnd: '08:00',
        sleepMinutes: 450,
        exercise: { isRest: false, activities: ['Natação'] },
      }),
      makeEntry({
        date: '2026-12-03',
        sleepStart: '02:00',
        sleepEnd: '09:30',
        sleepMinutes: 450,
        meals: {
          ...createEmptyMeals(),
          afternoon: { text: '', skipped: true },
        },
        exercise: { isRest: true, activities: [] },
      }),
      makeEntry({
        date: '2026-12-14',
        weightKg: 71.2,
        sleepStart: '01:00',
        sleepEnd: '08:00',
        sleepMinutes: 420,
        meals: {
          ...createEmptyMeals(),
          morning: { text: '', skipped: true },
          night: { text: '', skipped: true },
        },
        exercise: { isRest: false, activities: ['Basquete'] },
      }),
    ];

    const stats = computeHealthStats(entries);

    expect(stats.totalDays).toBe(4);
    expect(stats.spanDays).toBe(14);
    expect(stats.weeksObserved).toBe(2);

    // Weight
    expect(stats.weight.count).toBe(3);
    expect(stats.weight.first).toBe(70);
    expect(stats.weight.latest).toBe(71.2);
    expect(stats.weight.delta).toBe(1.2);
    expect(stats.weight.min).toBe(70);
    expect(stats.weight.max).toBe(71.2);

    // Sleep
    expect(stats.sleep.count).toBe(4);
    expect(stats.sleep.averageMinutes).toBe(420);
    expect(stats.sleep.nightsAbove7h).toBe(3);
    expect(stats.sleep.percentAbove7h).toBe(75);

    // Skipped meals
    expect(stats.meals.daysWithAnySkipped).toBe(3);
    expect(stats.meals.totalSkippedMeals).toBe(4);
    expect(stats.meals.byMeal.morning).toEqual({ count: 2, percent: 50 });
    expect(stats.meals.byMeal.afternoon).toEqual({ count: 1, percent: 25 });
    expect(stats.meals.byMeal.night).toEqual({ count: 1, percent: 25 });
    expect(stats.meals.byMeal.lunch).toEqual({ count: 0, percent: 0 });

    // Exercise
    expect(stats.exercise.activeDays).toBe(3);
    expect(stats.exercise.restDays).toBe(1);
    expect(stats.exercise.averageDaysPerWeek).toBe(1.5);
    expect(stats.exercise.longestStreak).toBe(2);
    expect(stats.exercise.topActivities[0]).toEqual({ name: 'Basquete', count: 2 });
    expect(stats.exercise.topActivities[1]).toEqual({ name: 'Natação', count: 2 });

    // Series ordering
    expect(buildWeightSeries(entries).map((p) => p.date)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-14',
    ]);
    expect(buildSleepSeries(entries)).toHaveLength(4);
  });

  it('filters entries accurately by period window', () => {
    const entries = [
      makeEntry({ date: '2026-12-01' }),
      makeEntry({ date: '2026-12-22' }),
      makeEntry({ date: '2026-12-28' }),
    ];

    expect(filterEntriesByPeriod(entries, '7d', '2026-12-28').map((e) => e.date)).toEqual([
      '2026-12-22',
      '2026-12-28',
    ]);
    expect(filterEntriesByPeriod(entries, '30d', '2026-12-28')).toHaveLength(3);
  });

  it('splits multi-exercise lines outside parentheses and alerts only past missing meals/exercise', () => {
    expect(
      parseActivitiesInput('Caminhada + Natação (livre, costas) e Alongamento'),
    ).toEqual(['Caminhada', 'Natação (livre, costas)', 'Alongamento']);

    const pastIncomplete = makeEntry({ date: '2026-12-27' });
    const missing = getMissingHealthFields(pastIncomplete, '2026-12-28');
    expect(missing.isIncomplete).toBe(true);
    expect(missing.missingMeals).toHaveLength(4);
    expect(missing.missingExercise).toBe(true);
    expect(missing.summary).not.toMatch(/peso|sono/i);

    // Today never triggers alert
    expect(
      getMissingHealthFields(makeEntry({ date: '2026-12-28' }), '2026-12-28')
        .isIncomplete,
    ).toBe(false);

    // Past day with all meals + exercise (even without weight or sleep) is complete
    const pastComplete = makeEntry({
      date: '2026-12-26',
      meals: {
        morning: { text: 'Café', skipped: false },
        lunch: { text: 'Almoço', skipped: false },
        afternoon: { text: '', skipped: true },
        night: { text: 'Jantar', skipped: false },
      },
      exercise: { isRest: true, activities: [] },
    });
    expect(getMissingHealthFields(pastComplete, '2026-12-28').isIncomplete).toBe(
      false,
    );
  });

  it('unifies activity synonyms and strips notes/distances in topActivities stats', () => {
    const entries = [
      makeEntry({ date: '2026-11-01', exercise: { isRest: false, activities: ['Nadar'] } }),
      makeEntry({ date: '2026-11-02', exercise: { isRest: false, activities: ['Natação 1500 (ok)'] } }),
      makeEntry({ date: '2026-11-03', exercise: { isRest: false, activities: ['natação (1000m)'] } }),
      makeEntry({ date: '2026-11-04', exercise: { isRest: false, activities: ['Hang'] } }),
      makeEntry({ date: '2026-11-05', exercise: { isRest: false, activities: ['deadhang'] } }),
      makeEntry({ date: '2026-11-06', exercise: { isRest: false, activities: ['Andar'] } }),
      makeEntry({ date: '2026-11-07', exercise: { isRest: false, activities: ['Caminhada'] } }),
      makeEntry({ date: '2026-11-08', exercise: { isRest: false, activities: ['Correr'] } }),
      makeEntry({ date: '2026-11-09', exercise: { isRest: false, activities: ['corrida'] } }),
      makeEntry({ date: '2026-11-10', exercise: { isRest: false, activities: ['Skate 1'] } }),
      makeEntry({ date: '2026-11-11', exercise: { isRest: false, activities: ['skate'] } }),
      makeEntry({ date: '2026-11-12', exercise: { isRest: false, activities: ['Força A em casa'] } }),
      makeEntry({ date: '2026-11-13', exercise: { isRest: false, activities: ['Força B'] } }),
      makeEntry({ date: '2026-11-14', exercise: { isRest: false, activities: ['futebol (goleiro)'] } }),
    ];

    const stats = computeHealthStats(entries);
    const byName = new Map(stats.exercise.topActivities.map((a) => [a.name, a.count]));
    expect(byName.get('Natação')).toBe(3);
    expect(byName.get('Deadhang')).toBe(2);
    expect(byName.get('Caminhada')).toBe(2);
    expect(byName.get('Corrida')).toBe(2);
    expect(byName.get('Skate')).toBe(2);
    expect(byName.get('Força')).toBe(2);
    expect(byName.get('Futebol')).toBe(1);
    expect(byName.has('Nadar')).toBe(false);
    expect(byName.has('Hang')).toBe(false);
  });
});
