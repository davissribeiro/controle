import type { HealthEntry, HealthMeals } from '@/core/types/entities';
import {
  calculateSleepMinutes,
  createEmptyMeals,
  parseActivitiesInput,
} from '@/modules/health/utils';

export interface ParsedHealthEntry {
  tempId: string;
  date: string; // YYYY-MM-DD
  weightKg: number | null;
  weightNote?: string;
  sleepStart?: string;
  sleepEnd?: string;
  sleepMinutes: number | null;
  sleepNote?: string;
  meals: HealthMeals;
  exercise: {
    isRest: boolean;
    activities: string[];
    note?: string;
  };
  warnings: string[];
  isDuplicate: boolean;
  selected: boolean;
}

export interface HealthParseResult {
  entries: ParsedHealthEntry[];
  ignoredLines: number;
  warnings: string[];
  detectedWeeklyLines: number;
}

export type WeeklyAnchorMode = 'end' | 'start';

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function addDaysToIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function parseDecimal(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  const val = Number(normalized);
  if (!Number.isFinite(val) || val <= 0 || val > 400) return null;
  return Math.round(val * 100) / 100;
}

function parseTimeToken(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})(?:[h:](\d{1,2})?)?$/i);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${pad2(hour)}:${pad2(minute)}`;
}

function extractTrailingParenNote(raw: string): { main: string; note?: string } {
  const match = raw.trim().match(/^(.*?)\s*\(([^)]+)\)\s*\.?$/);
  if (!match) return { main: raw.trim() };
  return {
    main: match[1].trim(),
    note: match[2].trim() || undefined,
  };
}

function parseWeightFragment(raw: string): {
  weightKg: number | null;
  weightNote?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { weightKg: null };

  const match = trimmed.match(
    /^(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg)?\s*(?:\(([^)]+)\))?\.?$/i,
  );
  if (!match) return { weightKg: null };

  return {
    weightKg: parseDecimal(match[1]),
    weightNote: match[2]?.trim() || undefined,
  };
}

function parseSleepLine(raw: string): {
  sleepStart?: string;
  sleepEnd?: string;
  sleepMinutes: number | null;
  sleepNote?: string;
  warning?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed || /^h\s*-\s*h$/i.test(trimmed)) {
    return { sleepMinutes: null };
  }

  const { main, note } = extractTrailingParenNote(trimmed);
  const rangeMatch = main.match(
    /^(\d{1,2}(?:[h:]\d{1,2})?h?)\s*[-–—]\s*(\d{1,2}(?:[h:]\d{1,2})?h?)$/i,
  );
  if (!rangeMatch) {
    return {
      sleepMinutes: null,
      sleepNote: trimmed,
      warning: `Horário de sono não reconhecido: "${trimmed}"`,
    };
  }

  const start = parseTimeToken(rangeMatch[1]);
  const end = parseTimeToken(rangeMatch[2]);
  if (!start || !end) {
    return {
      sleepMinutes: null,
      sleepNote: note,
      warning: `Horário de sono inválido: "${trimmed}"`,
    };
  }

  return {
    sleepStart: start,
    sleepEnd: end,
    sleepMinutes: calculateSleepMinutes(start, end),
    sleepNote: note,
  };
}

function parseMealValue(raw: string): { text: string; skipped: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { text: '', skipped: false };
  if (/^pulei\.?$/i.test(trimmed)) {
    return { text: '', skipped: true };
  }
  return { text: trimmed, skipped: false };
}

function isRestToken(raw: string): boolean {
  const norm = stripAccents(raw.trim().replace(/\.+$/, ''));
  return (
    norm === 'descanso' ||
    norm === 'zero' ||
    norm === '0' ||
    norm === 'nada' ||
    norm === '-'
  );
}

function formatActivityLabel(raw: string): string {
  const trimmed = raw.trim().replace(/\.+$/, '').trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isNonWorkoutStatusToken(raw: string): string | null {
  const norm = stripAccents(raw.trim().replace(/\.+$/, ''));
  if (norm === 'ferias') return 'Férias';
  if (norm === 'gripe' || norm === 'doente') return formatActivityLabel(raw);
  return null;
}

function parseExerciseValue(raw: string): {
  isRest: boolean;
  activities: string[];
  note?: string;
} {
  const trimmed = raw.trim().replace(/\.+$/, '').trim();
  if (!trimmed) {
    return { isRest: false, activities: [] };
  }
  if (isRestToken(trimmed)) {
    return { isRest: true, activities: [] };
  }
  const statusNote = isNonWorkoutStatusToken(trimmed);
  if (statusNote) {
    return { isRest: true, activities: [], note: statusNote };
  }

  const activities = parseActivitiesInput(trimmed)
    .filter((a) => !isRestToken(a))
    .map(formatActivityLabel)
    .filter(Boolean);

  return {
    isRest: false,
    activities,
  };
}

const DATE_HEADER_RE =
  /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s*[-–—]\s*(.+))?$/;

// Matches compact weekly format: "17/01 - 80,5kg zero/andar/nadar/..." or "19/09 - ?? zero/zero/..."
const COMPACT_WEEKLY_RE =
  /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*[-–—]\s*(\?\?|\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg)?\s+(.+\/.+)$/i;

interface RawDayBlock {
  day: number;
  month: number;
  explicitYear?: number;
  inlineWeight?: string;
  compactActivities?: string[];
  lines: string[];
}

/**
 * Tolerant parser for daily health logs AND compact weekly weight/exercise summaries.
 * Handles missing years across year boundaries, multiple exercises per day
 * (separated by '+', ',', ';', '/', '&', ' e ', or multiple Exercício lines),
 * overnight sleep ranges, skipped meals ("pulei"), rest days ("descanso" / "zero"),
 * and compact weekly lines ("dd/mm - peso act1/act2/act3/...").
 */
export function parseHealthText(
  rawText: string,
  options: {
    referenceYear?: number;
    existingDates?: Set<string>;
    weeklyAnchor?: WeeklyAnchorMode;
  } = {},
): HealthParseResult {
  const referenceYear = options.referenceYear ?? new Date().getFullYear();
  const existingDates = options.existingDates ?? new Set<string>();
  const weeklyAnchor: WeeklyAnchorMode = options.weeklyAnchor ?? 'end';

  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const blocks: RawDayBlock[] = [];
  let current: RawDayBlock | null = null;
  let ignoredLines = 0;
  let detectedWeeklyLines = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-_=]{3,}$/.test(line) || line === '/') {
      continue;
    }

    const compactMatch = line.match(COMPACT_WEEKLY_RE);
    if (compactMatch) {
      const day = Number(compactMatch[1]);
      const month = Number(compactMatch[2]);
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        const yearRaw = compactMatch[3];
        const explicitYear = yearRaw
          ? yearRaw.length === 2
            ? 2000 + Number(yearRaw)
            : Number(yearRaw)
          : undefined;
        const rawActs = compactMatch[5]
          .split('/')
          .map((t) => t.trim())
          .filter(Boolean);
        current = {
          day,
          month,
          explicitYear,
          inlineWeight: compactMatch[4],
          compactActivities: rawActs,
          lines: [],
        };
        blocks.push(current);
        detectedWeeklyLines += 1;
        continue;
      }
    }

    const headerMatch = line.match(DATE_HEADER_RE);
    if (headerMatch) {
      const day = Number(headerMatch[1]);
      const month = Number(headerMatch[2]);
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        const yearRaw = headerMatch[3];
        const explicitYear = yearRaw
          ? yearRaw.length === 2
            ? 2000 + Number(yearRaw)
            : Number(yearRaw)
          : undefined;
        current = {
          day,
          month,
          explicitYear,
          inlineWeight: headerMatch[4]?.trim(),
          lines: [],
        };
        blocks.push(current);
        continue;
      }
    }

    if (current) {
      current.lines.push(line);
    } else {
      ignoredLines += 1;
    }
  }

  // Infer direction (newest-first vs oldest-first) to handle Dec/Jan year rollover
  let descending = true;
  if (blocks.length >= 2) {
    const first = blocks[0];
    const second = blocks[1];
    const firstKey = first.month * 100 + first.day;
    const secondKey = second.month * 100 + second.day;
    if (first.month === second.month) {
      descending = first.day >= second.day;
    } else if (Math.abs(first.month - second.month) <= 2) {
      descending = firstKey >= secondKey;
    } else {
      descending = first.month <= 2 && second.month >= 11;
    }
  }

  let runningYear = referenceYear;
  let prevMonth: number | null = null;
  const globalWarnings: string[] = [];
  const mergedByDate = new Map<string, ParsedHealthEntry>();
  let seq = 0;

  const upsertEntry = (
    isoDate: string,
    patch: {
      weightKg?: number | null;
      weightNote?: string;
      sleepStart?: string;
      sleepEnd?: string;
      sleepMinutes?: number | null;
      sleepNote?: string;
      meals?: HealthMeals;
      exercise?: ParsedHealthEntry['exercise'];
      warnings?: string[];
      markDuplicateIfAlreadyInFile?: boolean;
    },
  ) => {
    const existing = mergedByDate.get(isoDate);
    if (!existing) {
      const isDuplicateInDb = existingDates.has(isoDate);
      mergedByDate.set(isoDate, {
        tempId: `h-${seq++}-${isoDate}`,
        date: isoDate,
        weightKg: patch.weightKg ?? null,
        weightNote: patch.weightNote,
        sleepStart: patch.sleepStart,
        sleepEnd: patch.sleepEnd,
        sleepMinutes: patch.sleepMinutes ?? null,
        sleepNote: patch.sleepNote,
        meals: patch.meals ?? createEmptyMeals(),
        exercise: patch.exercise ?? { isRest: false, activities: [] },
        warnings: [...(patch.warnings ?? [])],
        isDuplicate: isDuplicateInDb,
        selected: !isDuplicateInDb,
      });
      return;
    }

    if (patch.markDuplicateIfAlreadyInFile) {
      existing.warnings.push('Data repetida no arquivo importado.');
      existing.isDuplicate = true;
      existing.selected = false;
    }
    if (patch.weightKg != null) existing.weightKg = patch.weightKg;
    if (patch.weightNote) existing.weightNote = patch.weightNote;
    if (patch.sleepStart) existing.sleepStart = patch.sleepStart;
    if (patch.sleepEnd) existing.sleepEnd = patch.sleepEnd;
    if (patch.sleepMinutes != null) existing.sleepMinutes = patch.sleepMinutes;
    if (patch.sleepNote) existing.sleepNote = patch.sleepNote;
    if (patch.exercise) {
      if (patch.exercise.activities.length > 0) {
        existing.exercise.isRest = false;
        existing.exercise.activities = [
          ...existing.exercise.activities,
          ...patch.exercise.activities,
        ];
      } else if (patch.exercise.isRest && existing.exercise.activities.length === 0) {
        existing.exercise.isRest = true;
      }
      if (patch.exercise.note) existing.exercise.note = patch.exercise.note;
    }
    if (patch.warnings?.length) {
      existing.warnings.push(...patch.warnings);
    }
  };

  blocks.forEach((block) => {
    if (block.explicitYear) {
      runningYear = block.explicitYear;
    } else if (prevMonth != null) {
      if (descending && block.month - prevMonth >= 6) {
        runningYear -= 1;
      } else if (!descending && prevMonth - block.month >= 6) {
        runningYear += 1;
      }
    }
    prevMonth = block.month;

    const anchorIso = `${runningYear}-${pad2(block.month)}-${pad2(block.day)}`;

    // Compact weekly summary format: distribute slash-separated daily exercises
    if (block.compactActivities && block.compactActivities.length > 0) {
      const weightKg = block.inlineWeight ? parseDecimal(block.inlineWeight) : null;
      const total = block.compactActivities.length;

      block.compactActivities.forEach((token, idx) => {
        const offset = weeklyAnchor === 'end' ? idx - (total - 1) : idx;
        const targetDate = addDaysToIso(anchorIso, offset);
        const parsedEx = parseExerciseValue(token);
        const isAnchor = targetDate === anchorIso;
        upsertEntry(targetDate, {
          weightKg: isAnchor ? weightKg : undefined,
          exercise: parsedEx,
        });
      });

      // Ensure anchor date always receives weight even if tokens didn't land on it
      if (weightKg != null) {
        upsertEntry(anchorIso, { weightKg });
      }
      return;
    }

    const warnings: string[] = [];
    let weightKg: number | null = null;
    let weightNote: string | undefined;
    if (block.inlineWeight) {
      const parsed = parseWeightFragment(block.inlineWeight);
      weightKg = parsed.weightKg;
      weightNote = parsed.weightNote;
      if (weightKg == null) {
        warnings.push(`Peso no cabeçalho não reconhecido: "${block.inlineWeight}"`);
      }
    }

    let sleepStart: string | undefined;
    let sleepEnd: string | undefined;
    let sleepMinutes: number | null = null;
    let sleepNote: string | undefined;
    const meals = createEmptyMeals();
    let exercise: ParsedHealthEntry['exercise'] = {
      isRest: false,
      activities: [],
    };
    let inExerciseSection = false;

    for (const line of block.lines) {
      const kvMatch = line.match(/^([^:]{2,20}):(.*)$/);
      if (!kvMatch) {
        // Support continuation lines directly under "Exercício:"
        if (inExerciseSection) {
          const extra = parseExerciseValue(line);
          if (extra.activities.length > 0) {
            exercise.isRest = false;
            exercise.activities.push(...extra.activities);
          }
        }
        continue;
      }

      const key = stripAccents(kvMatch[1].trim());
      const value = kvMatch[2].trim();
      inExerciseSection = false;

      if (key === 'comida' || key === 'refeicoes') continue;

      if (key === 'peso') {
        if (value) {
          const parsed = parseWeightFragment(value);
          weightKg = parsed.weightKg;
          weightNote = parsed.weightNote ?? weightNote;
          if (weightKg == null) {
            warnings.push(`Peso não reconhecido: "${value}"`);
          }
        }
      } else if (key === 'sono') {
        const parsedSleep = parseSleepLine(value);
        sleepStart = parsedSleep.sleepStart;
        sleepEnd = parsedSleep.sleepEnd;
        sleepMinutes = parsedSleep.sleepMinutes;
        sleepNote = parsedSleep.sleepNote;
        if (parsedSleep.warning) warnings.push(parsedSleep.warning);
      } else if (key === 'manha' || key === 'cafe' || key === 'cafe da manha') {
        meals.morning = parseMealValue(value);
      } else if (key === 'almoco') {
        meals.lunch = parseMealValue(value);
      } else if (key === 'tarde' || key === 'lanche') {
        meals.afternoon = parseMealValue(value);
      } else if (key === 'noite' || key === 'jantar') {
        meals.night = parseMealValue(value);
      } else if (
        key === 'exercicio' ||
        key === 'exercicios' ||
        key === 'treino' ||
        key === 'treinos'
      ) {
        inExerciseSection = true;
        const parsedEx = parseExerciseValue(value);
        if (parsedEx.activities.length > 0) {
          exercise.isRest = false;
          exercise.activities.push(...parsedEx.activities);
        } else if (parsedEx.isRest && exercise.activities.length === 0) {
          exercise.isRest = true;
        }
      }
    }

    upsertEntry(anchorIso, {
      weightKg,
      weightNote,
      sleepStart,
      sleepEnd,
      sleepMinutes,
      sleepNote,
      meals,
      exercise,
      warnings,
      markDuplicateIfAlreadyInFile: mergedByDate.has(anchorIso),
    });
  });

  const entries = [...mergedByDate.values()].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  if (entries.length === 0 && rawText.trim().length > 0) {
    globalWarnings.push(
      'Nenhuma data no formato dd/mm foi encontrada no texto fornecido.',
    );
  }

  return {
    entries,
    ignoredLines,
    warnings: globalWarnings,
    detectedWeeklyLines,
  };
}

export function existingHealthDatesSet(entries: HealthEntry[]): Set<string> {
  return new Set(entries.map((e) => e.date));
}
