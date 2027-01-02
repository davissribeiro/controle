import type { HealthEntry, HealthMeals } from '@/core/types/entities';

export type HealthPeriod = '7d' | '30d' | '90d' | 'all';

export type MealKey = keyof HealthMeals;

export const MEAL_LABELS: Array<{ key: MealKey; label: string; placeholder: string }> = [
  { key: 'morning', label: 'Manhã', placeholder: 'Ex.: Café da manhã...' },
  { key: 'lunch', label: 'Almoço', placeholder: 'Ex.: Refeição do almoço...' },
  { key: 'afternoon', label: 'Tarde', placeholder: 'Ex.: Lanche da tarde...' },
  { key: 'night', label: 'Noite', placeholder: 'Ex.: Jantar ou lanche da noite...' },
];

export const PERIOD_OPTIONS: Array<{ value: HealthPeriod; label: string }> = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: '90d', label: '90 dias' },
  { value: 'all', label: 'Tudo' },
];

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDateLocal(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateShortPtBr(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
  return formatted.replace(/\./g, '').replace(/^\w/, (c) => c.toUpperCase());
}

export function formatDateCompactPtBr(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

export function formatDateLongPtBr(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/**
 * Calculates sleep duration in minutes between two HH:mm values.
 * Handles overnight spans (e.g. 23:30 -> 07:00 = 450 minutes).
 */
export function calculateSleepMinutes(
  start?: string | null,
  end?: string | null,
): number | null {
  if (!start || !end) return null;
  const startMatch = start.trim().match(TIME_RE);
  const endMatch = end.trim().match(TIME_RE);
  if (!startMatch || !endMatch) return null;

  const startTotal = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  const endTotal = Number(endMatch[1]) * 60 + Number(endMatch[2]);

  if (startTotal === endTotal) return null;

  const diff = endTotal - startTotal;
  return diff > 0 ? diff : diff + 24 * 60;
}

export function formatSleepDuration(minutes?: number | null): string {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) {
    return '—';
  }
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function parseWeightInput(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim().replace(/\s*kg$/i, '').trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 400) {
    return 'invalid';
  }
  return Math.round(parsed * 100) / 100;
}

export function formatWeightKg(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: value % 1 === 0 ? 1 : 2,
    maximumFractionDigits: 2,
  }).format(value)} kg`;
}

/**
 * Splits exercise activities while preserving commas/separators inside parentheses.
 * Recognizes ',', ';', '+', '/', '&', newlines, and ' e '.
 */
export function parseActivitiesInput(raw: string): string[] {
  const cleaned = raw.trim().replace(/\.+$/, '').trim();
  if (!cleaned) return [];

  const parts: string[] = [];
  let depth = 0;
  let buf = '';

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);

    if (depth === 0) {
      if (ch === ',' || ch === ';' || ch === '+' || ch === '/' || ch === '&' || ch === '\n') {
        if (buf.trim()) parts.push(buf.trim());
        buf = '';
        continue;
      }
      if (
        cleaned.slice(i, i + 3).toLowerCase() === ' e ' &&
        buf.trim().length > 0
      ) {
        parts.push(buf.trim());
        buf = '';
        i += 2;
        continue;
      }
    }
    buf += ch;
  }
  if (buf.trim()) parts.push(buf.trim());

  return parts
    .map((item) => item.replace(/\.+$/, '').trim())
    .filter(Boolean);
}

export function filterEntriesByPeriod(
  entries: HealthEntry[],
  period: HealthPeriod,
  referenceDate: string = getTodayIsoDate(),
): HealthEntry[] {
  if (period === 'all') return entries;
  const daysMap: Record<Exclude<HealthPeriod, 'all'>, number> = {
    '7d': 7,
    '30d': 30,
    '90d': 90,
  };
  const days = daysMap[period];
  const ref = parseIsoDateLocal(referenceDate);
  const cutoff = new Date(ref);
  cutoff.setDate(cutoff.getDate() - (days - 1));

  return entries.filter((entry) => {
    const entryDate = parseIsoDateLocal(entry.date);
    return entryDate >= cutoff && entryDate <= ref;
  });
}

export function createEmptyMeals(): HealthMeals {
  return {
    morning: { text: '', skipped: false },
    lunch: { text: '', skipped: false },
    afternoon: { text: '', skipped: false },
    night: { text: '', skipped: false },
  };
}

export function countSkippedMealsInEntry(entry: HealthEntry): number {
  return MEAL_LABELS.reduce(
    (acc, meal) => acc + (entry.meals[meal.key]?.skipped ? 1 : 0),
    0,
  );
}

export interface MissingHealthInfo {
  missingMeals: MealKey[];
  missingExercise: boolean;
  isIncomplete: boolean;
  summary: string;
}

/**
 * Flags past days (< todayIso) that are missing any meal or exercise status.
 * Weight and sleep are optional and never trigger an incomplete warning.
 */
export function getMissingHealthFields(
  entry: HealthEntry,
  todayIso: string = getTodayIsoDate(),
): MissingHealthInfo {
  if (entry.date >= todayIso) {
    return {
      missingMeals: [],
      missingExercise: false,
      isIncomplete: false,
      summary: '',
    };
  }

  const missingMeals = MEAL_LABELS.filter((m) => {
    const meal = entry.meals[m.key];
    return !meal?.skipped && !meal?.text?.trim();
  }).map((m) => m.key);

  const missingExercise =
    !entry.exercise.isRest && entry.exercise.activities.length === 0;

  const parts: string[] = [];
  if (missingMeals.length === 4) {
    parts.push('Refeições');
  } else if (missingMeals.length > 0) {
    const labels = missingMeals.map(
      (key) => MEAL_LABELS.find((m) => m.key === key)?.label ?? key,
    );
    parts.push(labels.join(', '));
  }
  if (missingExercise) {
    parts.push('Exercício');
  }

  return {
    missingMeals,
    missingExercise,
    isIncomplete: parts.length > 0,
    summary: parts.join(' · '),
  };
}

export interface ChartDataPoint {
  date: string;
  label: string;
  value: number;
  displayValue: string;
  secondary?: string;
}

export function buildWeightSeries(entries: HealthEntry[]): ChartDataPoint[] {
  return [...entries]
    .filter((e): e is HealthEntry & { weightKg: number } =>
      typeof e.weightKg === 'number' && Number.isFinite(e.weightKg),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      date: entry.date,
      label: formatDateCompactPtBr(entry.date),
      value: entry.weightKg,
      displayValue: formatWeightKg(entry.weightKg),
      secondary: entry.weightNote || undefined,
    }));
}

export function buildSleepSeries(entries: HealthEntry[]): ChartDataPoint[] {
  return [...entries]
    .filter((e): e is HealthEntry & { sleepMinutes: number } =>
      typeof e.sleepMinutes === 'number' && e.sleepMinutes > 0,
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => {
      const range =
        entry.sleepStart && entry.sleepEnd
          ? `${entry.sleepStart}–${entry.sleepEnd}`
          : undefined;
      const note = entry.sleepNote ? ` · ${entry.sleepNote}` : '';
      return {
        date: entry.date,
        label: formatDateCompactPtBr(entry.date),
        value: Math.round((entry.sleepMinutes / 60) * 100) / 100,
        displayValue: formatSleepDuration(entry.sleepMinutes),
        secondary: range ? `${range}${note}` : entry.sleepNote || undefined,
      };
    });
}

export interface HealthStats {
  totalDays: number;
  spanDays: number;
  weeksObserved: number;
  weight: {
    count: number;
    first: number | null;
    latest: number | null;
    min: number | null;
    max: number | null;
    average: number | null;
    delta: number | null;
  };
  sleep: {
    count: number;
    averageMinutes: number | null;
    minMinutes: number | null;
    maxMinutes: number | null;
    nightsAbove7h: number;
    percentAbove7h: number;
  };
  meals: {
    daysWithAnySkipped: number;
    totalSkippedMeals: number;
    byMeal: Record<MealKey, { count: number; percent: number }>;
  };
  exercise: {
    activeDays: number;
    restDays: number;
    averageDaysPerWeek: number;
    longestStreak: number;
    topActivities: Array<{ name: string; count: number }>;
  };
}

function stripAccentsLower(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function displayActivityLabel(raw: string): string {
  const cleaned = raw.trim().replace(/\.+$/, '');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const ACTIVITY_CANONICAL_RULES: Array<{
  pattern: RegExp;
  key: string;
  label: string;
}> = [
  { pattern: /^(?:nadar|natacao)\b/, key: 'natacao', label: 'Natação' },
  { pattern: /^(?:dead\s*hang|hang)\b/, key: 'deadhang', label: 'Deadhang' },
  { pattern: /^(?:andar|caminhar|caminhada)\b/, key: 'caminhada', label: 'Caminhada' },
  { pattern: /^(?:correr|corrida)\b/, key: 'corrida', label: 'Corrida' },
  { pattern: /^(?:flexao|flexoes)\b/, key: 'flexao', label: 'Flexão' },
  { pattern: /^(?:escalar|escalada)\b/, key: 'escalada', label: 'Escalada' },
  { pattern: /^skate\b/, key: 'skate', label: 'Skate' },
  { pattern: /^basquete\b/, key: 'basquete', label: 'Basquete' },
  { pattern: /^futebol\b/, key: 'futebol', label: 'Futebol' },
  { pattern: /^(?:forca|treino de forca|musculacao|academia)\b/, key: 'forca', label: 'Força' },
  { pattern: /^(?:pedalar|pedal|bike|bicicleta|ciclismo)\b/, key: 'ciclismo', label: 'Ciclismo' },
  { pattern: /^(?:alongar|alongamento)\b/, key: 'alongamento', label: 'Alongamento' },
];

/**
 * Groups activity variations (synonyms, parenthetical notes, and trailing numbers/distances)
 * into a single canonical category for Health statistics while preserving the raw entry text.
 */
export function canonicalizeActivityCategory(raw: string): {
  key: string;
  label: string;
} {
  const withoutParens = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\.+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!withoutParens) return { key: '', label: '' };

  const withoutTrailingNumbers = withoutParens
    .replace(/(?:\s+\d+(?:[.,]\d+)?\s*(?:m|km|min|h|x)?)+$/i, '')
    .trim();
  const base = withoutTrailingNumbers || withoutParens;
  const norm = stripAccentsLower(base);

  for (const rule of ACTIVITY_CANONICAL_RULES) {
    if (rule.pattern.test(norm)) {
      return { key: rule.key, label: rule.label };
    }
  }

  return {
    key: norm,
    label: displayActivityLabel(base),
  };
}

export function computeHealthStats(entries: HealthEntry[]): HealthStats {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const totalDays = sorted.length;

  let spanDays = totalDays;
  if (sorted.length >= 2) {
    const start = parseIsoDateLocal(sorted[0].date).getTime();
    const end = parseIsoDateLocal(sorted[sorted.length - 1].date).getTime();
    spanDays = Math.max(
      totalDays,
      Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1,
    );
  }
  const weeksObserved = totalDays > 0 ? Math.max(1, spanDays / 7) : 0;

  // Weight
  const withWeight = sorted.filter(
    (e): e is HealthEntry & { weightKg: number } =>
      typeof e.weightKg === 'number' && Number.isFinite(e.weightKg),
  );
  const weightValues = withWeight.map((e) => e.weightKg);
  const firstWeight = weightValues.length > 0 ? weightValues[0] : null;
  const latestWeight =
    weightValues.length > 0 ? weightValues[weightValues.length - 1] : null;
  const weightStats = {
    count: weightValues.length,
    first: firstWeight,
    latest: latestWeight,
    min: weightValues.length > 0 ? Math.min(...weightValues) : null,
    max: weightValues.length > 0 ? Math.max(...weightValues) : null,
    average:
      weightValues.length > 0
        ? Math.round(
            (weightValues.reduce((a, b) => a + b, 0) / weightValues.length) *
              100,
          ) / 100
        : null,
    delta:
      firstWeight != null && latestWeight != null && weightValues.length >= 2
        ? Math.round((latestWeight - firstWeight) * 100) / 100
        : null,
  };

  // Sleep
  const sleepValues = sorted
    .map((e) => e.sleepMinutes ?? calculateSleepMinutes(e.sleepStart, e.sleepEnd))
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const nightsAbove7h = sleepValues.filter((m) => m >= 420).length;
  const sleepStats = {
    count: sleepValues.length,
    averageMinutes:
      sleepValues.length > 0
        ? Math.round(sleepValues.reduce((a, b) => a + b, 0) / sleepValues.length)
        : null,
    minMinutes: sleepValues.length > 0 ? Math.min(...sleepValues) : null,
    maxMinutes: sleepValues.length > 0 ? Math.max(...sleepValues) : null,
    nightsAbove7h,
    percentAbove7h:
      sleepValues.length > 0
        ? Math.round((nightsAbove7h / sleepValues.length) * 100)
        : 0,
  };

  // Skipped meals
  const byMeal: Record<MealKey, { count: number; percent: number }> = {
    morning: { count: 0, percent: 0 },
    lunch: { count: 0, percent: 0 },
    afternoon: { count: 0, percent: 0 },
    night: { count: 0, percent: 0 },
  };
  let daysWithAnySkipped = 0;
  let totalSkippedMeals = 0;

  for (const entry of sorted) {
    let anySkipped = false;
    for (const meal of MEAL_LABELS) {
      if (entry.meals[meal.key]?.skipped) {
        byMeal[meal.key].count += 1;
        totalSkippedMeals += 1;
        anySkipped = true;
      }
    }
    if (anySkipped) daysWithAnySkipped += 1;
  }

  for (const meal of MEAL_LABELS) {
    byMeal[meal.key].percent =
      totalDays > 0 ? Math.round((byMeal[meal.key].count / totalDays) * 100) : 0;
  }

  // Exercise
  let activeDays = 0;
  let restDays = 0;
  let currentStreak = 0;
  let longestStreak = 0;
  let prevActiveDateMs: number | null = null;
  const activityCounts = new Map<string, { name: string; count: number }>();

  for (const entry of sorted) {
    const hasActivity =
      !entry.exercise.isRest && entry.exercise.activities.length > 0;
    const entryMs = parseIsoDateLocal(entry.date).getTime();

    if (hasActivity) {
      activeDays += 1;
      if (
        prevActiveDateMs != null &&
        Math.round((entryMs - prevActiveDateMs) / (24 * 60 * 60 * 1000)) === 1
      ) {
        currentStreak += 1;
      } else {
        currentStreak = 1;
      }
      if (currentStreak > longestStreak) longestStreak = currentStreak;
      prevActiveDateMs = entryMs;

      const seenDayCategories = new Set<string>();
      for (const act of entry.exercise.activities) {
        const { key, label } = canonicalizeActivityCategory(act);
        if (!key || seenDayCategories.has(key)) continue;
        seenDayCategories.add(key);
        const existing = activityCounts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          activityCounts.set(key, { name: label, count: 1 });
        }
      }
    } else if (entry.exercise.isRest) {
      restDays += 1;
      currentStreak = 0;
      prevActiveDateMs = null;
    } else {
      currentStreak = 0;
      prevActiveDateMs = null;
    }
  }

  const topActivities = [...activityCounts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, 10);

  return {
    totalDays,
    spanDays,
    weeksObserved,
    weight: weightStats,
    sleep: sleepStats,
    meals: {
      daysWithAnySkipped,
      totalSkippedMeals,
      byMeal,
    },
    exercise: {
      activeDays,
      restDays,
      averageDaysPerWeek:
        weeksObserved > 0
          ? Math.round((activeDays / weeksObserved) * 10) / 10
          : 0,
      longestStreak,
      topActivities,
    },
  };
}
