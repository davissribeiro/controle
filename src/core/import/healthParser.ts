import type { HealthEntry, HealthMeals } from '@/core/types/entities';
import {
  calculateSleepMinutes,
  createEmptyMeals,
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
}

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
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

function parseExerciseValue(raw: string): {
  isRest: boolean;
  activities: string[];
  note?: string;
} {
  const trimmed = raw.trim().replace(/\.+$/, '').trim();
  if (!trimmed) {
    return { isRest: false, activities: [] };
  }
  if (/^descanso$/i.test(stripAccents(trimmed))) {
    return { isRest: true, activities: [] };
  }

  // Split by '+', ',', ';', or ' e ' outside parentheses
  const parts: string[] = [];
  let depth = 0;
  let buf = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);

    if (depth === 0) {
      if (ch === '+' || ch === ',' || ch === ';') {
        if (buf.trim()) parts.push(buf.trim());
        buf = '';
        continue;
      }
      if (
        trimmed.slice(i, i + 3).toLowerCase() === ' e ' &&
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

  const activities = parts
    .map((p) => p.replace(/\.+$/, '').trim())
    .filter(Boolean);

  return {
    isRest: false,
    activities,
  };
}

const DATE_HEADER_RE =
  /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s*[-–—]\s*(.+))?$/;

interface RawDayBlock {
  day: number;
  month: number;
  explicitYear?: number;
  inlineWeight?: string;
  lines: string[];
}

/**
 * Tolerant parser for daily health logs (controle saude.txt format).
 * Handles missing years across year boundaries, inline or separate weight lines,
 * overnight sleep ranges with parenthesized notes, skipped meals ("pulei"), and rest days ("descanso").
 */
export function parseHealthText(
  rawText: string,
  options: {
    referenceYear?: number;
    existingDates?: Set<string>;
  } = {},
): HealthParseResult {
  const referenceYear = options.referenceYear ?? new Date().getFullYear();
  const existingDates = options.existingDates ?? new Set<string>();

  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const blocks: RawDayBlock[] = [];
  let current: RawDayBlock | null = null;
  let ignoredLines = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-_=]{3,}$/.test(line) || line === '/') {
      continue;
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
      // Crossed boundary: Jan followed by Dec -> descending; Dec followed by Jan -> ascending
      descending = first.month <= 2 && second.month >= 11;
    }
  }

  let runningYear = referenceYear;
  let prevMonth: number | null = null;
  const seenDates = new Set<string>();
  const globalWarnings: string[] = [];
  const entries: ParsedHealthEntry[] = [];

  blocks.forEach((block, index) => {
    if (block.explicitYear) {
      runningYear = block.explicitYear;
    } else if (prevMonth != null) {
      if (descending && block.month - prevMonth >= 6) {
        // e.g. Jan (1) -> Dec (12) in reverse-chronological log
        runningYear -= 1;
      } else if (!descending && prevMonth - block.month >= 6) {
        // e.g. Dec (12) -> Jan (1) in chronological log
        runningYear += 1;
      }
    }
    prevMonth = block.month;

    const isoDate = `${runningYear}-${pad2(block.month)}-${pad2(block.day)}`;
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

    for (const line of block.lines) {
      const kvMatch = line.match(/^([^:]{2,20}):(.*)$/);
      if (!kvMatch) continue;
      const key = stripAccents(kvMatch[1].trim());
      const value = kvMatch[2].trim();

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
      } else if (key === 'exercicio' || key === 'exercicios' || key === 'treino') {
        exercise = parseExerciseValue(value);
      }
    }

    const isDuplicateInFile = seenDates.has(isoDate);
    if (isDuplicateInFile) {
      warnings.push('Data repetida no arquivo importado.');
    }
    seenDates.add(isoDate);

    const isDuplicateInDb = existingDates.has(isoDate);

    entries.push({
      tempId: `h-${index}-${isoDate}`,
      date: isoDate,
      weightKg,
      weightNote,
      sleepStart,
      sleepEnd,
      sleepMinutes,
      sleepNote,
      meals,
      exercise,
      warnings,
      isDuplicate: isDuplicateInDb || isDuplicateInFile,
      selected: !isDuplicateInDb && !isDuplicateInFile,
    });
  });

  if (entries.length === 0 && rawText.trim().length > 0) {
    globalWarnings.push(
      'Nenhuma data no formato dd/mm foi encontrada no texto fornecido.',
    );
  }

  return {
    entries,
    ignoredLines,
    warnings: globalWarnings,
  };
}

export function existingHealthDatesSet(entries: HealthEntry[]): Set<string> {
  return new Set(entries.map((e) => e.date));
}
