import { sanitizeExternalUrl } from '@/core/platform/links';
import type { Note, NoteTopicItem } from '@/core/types/entities';

export type FreeformBlock =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'list'; items: string[] };

export type InlineTextToken =
  | { type: 'text'; value: string }
  | { type: 'link'; label: string; href: string };

/**
 * Matches a bullet list line inside freeform text:
 * - `- item`, `– item`, `— item`, `* item` (marker + whitespace + content)
 * - `-Item` (dash directly before a letter, avoiding negative numbers like `-10`)
 * - `. item` (dot + whitespace + content, avoiding ellipses `...` or `.env`)
 * - `• item` / `•item` (unicode bullet)
 */
const BULLET_LINE_RE =
  /^(\s*)(?:([-–—*])\s+|(-)(?=[A-Za-zÀ-ÿ])|(\.)\s+|(•)\s*)(.+)$/;

/**
 * Matches a line that contains a bullet marker (with or without content yet),
 * used for smart Enter continuation inside the freeform editor.
 */
const EDITOR_BULLET_PREFIX_RE =
  /^(\s*)(?:([-–—*]\s+)|(\.\s+)|(•\s*))(.*)$/;

const URL_FINDER_RE = /\b(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi;
const TRAILING_PUNCT_RE = /[.,;:!?]+$/;

export function parseBulletLine(line: string): string | null {
  const match = line.match(BULLET_LINE_RE);
  if (!match) return null;
  const itemText = match[6]?.trim();
  return itemText ? itemText : null;
}

/**
 * Parses freeform note text into structured paragraphs and bullet lists,
 * detecting dot (`.` / `•`) and dash (`-` / `–` / `—`) or `*` list lines.
 */
export function parseFreeformBlocks(content: string): FreeformBlock[] {
  const normalized = content.replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const blocks: FreeformBlock[] = [];
  let forceNewBlock = true;

  for (const line of rawLines) {
    if (!line.trim()) {
      forceNewBlock = true;
      continue;
    }

    const bulletItem = parseBulletLine(line);
    if (bulletItem !== null) {
      const last = !forceNewBlock ? blocks[blocks.length - 1] : undefined;
      if (last && last.type === 'list') {
        last.items.push(bulletItem);
      } else {
        blocks.push({ type: 'list', items: [bulletItem] });
      }
      forceNewBlock = false;
      continue;
    }

    const last = !forceNewBlock ? blocks[blocks.length - 1] : undefined;
    if (last && last.type === 'paragraph') {
      last.lines.push(line);
    } else {
      blocks.push({ type: 'paragraph', lines: [line] });
    }
    forceNewBlock = false;
  }

  return blocks;
}

function stripTrailingPunctuation(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl;
  let trailing = '';

  // Trim standard sentence-ending punctuation
  const punctMatch = url.match(TRAILING_PUNCT_RE);
  if (punctMatch) {
    trailing = punctMatch[0] + trailing;
    url = url.slice(0, -punctMatch[0].length);
  }

  // Trim unbalanced closing parentheses (e.g. "(https://example.com)")
  while (url.endsWith(')')) {
    const opens = (url.match(/\(/g) ?? []).length;
    const closes = (url.match(/\)/g) ?? []).length;
    if (closes > opens) {
      url = url.slice(0, -1);
      trailing = ')' + trailing;
    } else {
      break;
    }
  }

  return { url, trailing };
}

/**
 * Splits a text string into plain text and safe clickable http/https link tokens.
 */
export function tokenizeTextWithLinks(text: string): InlineTextToken[] {
  if (!text) return [];
  const tokens: InlineTextToken[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text') {
      prev.value += value;
    } else {
      tokens.push({ type: 'text', value });
    }
  };
  let lastIndex = 0;

  URL_FINDER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_FINDER_RE.exec(text)) !== null) {
    const matchStart = match.index;
    const rawMatch = match[0];

    if (matchStart > lastIndex) {
      pushText(text.slice(lastIndex, matchStart));
    }

    const { url, trailing } = stripTrailingPunctuation(rawMatch);
    const safeHref = sanitizeExternalUrl(url);

    if (safeHref) {
      tokens.push({ type: 'link', label: url, href: safeHref });
      if (trailing) {
        pushText(trailing);
      }
    } else {
      pushText(rawMatch);
    }

    lastIndex = matchStart + rawMatch.length;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return tokens;
}

/**
 * Handles pressing Enter inside a freeform textarea:
 * - On a non-empty bullet line (`- item`, `. item`, `• item`, `* item`), continues the bullet on the next line.
 * - On an empty bullet line (`- `, `. `, `• `, `* `), exits the list by clearing the marker.
 * - Otherwise returns null so the browser performs default newline insertion.
 */
export function applyFreeformEnterKey(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): { value: string; cursor: number } | null {
  if (selectionStart !== selectionEnd) return null;

  const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const lineEndIdx = value.indexOf('\n', selectionStart);
  const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
  const currentLine = value.slice(lineStart, lineEnd);

  const match = currentLine.match(EDITOR_BULLET_PREFIX_RE);
  if (!match) return null;

  const indent = match[1] ?? '';
  const marker = match[2] ?? match[3] ?? match[4] ?? '';
  const restOfLine = match[5] ?? '';
  const prefixLength = indent.length + marker.length;

  // Only intercept when cursor is at or after the marker
  if (selectionStart < lineStart + prefixLength) return null;

  // Empty bullet item -> exit list cleanly
  if (!restOfLine.trim()) {
    const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
    return { value: nextValue, cursor: lineStart };
  }

  // Continue list with the same indentation and marker
  const normalizedMarker = marker.endsWith(' ') ? marker : `${marker} `;
  const insert = `\n${indent}${normalizedMarker}`;
  const nextValue =
    value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
  return {
    value: nextValue,
    cursor: selectionStart + insert.length,
  };
}

/**
 * Inserts or toggles a bullet prefix on the current line in the freeform editor.
 */
export function toggleBulletOnCurrentLine(
  value: string,
  selectionStart: number,
  marker = '- ',
): { value: string; cursor: number } {
  const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const lineEndIdx = value.indexOf('\n', selectionStart);
  const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
  const currentLine = value.slice(lineStart, lineEnd);

  const existing = currentLine.match(EDITOR_BULLET_PREFIX_RE);
  if (existing) {
    const indent = existing[1] ?? '';
    const existingMarker = existing[2] ?? existing[3] ?? existing[4] ?? '';
    const removeFrom = lineStart + indent.length;
    const removeTo = removeFrom + existingMarker.length;
    const nextValue = value.slice(0, removeFrom) + value.slice(removeTo);
    const nextCursor = Math.max(
      removeFrom,
      selectionStart - existingMarker.length,
    );
    return { value: nextValue, cursor: nextCursor };
  }

  const nextValue =
    value.slice(0, lineStart) + marker + value.slice(lineStart);
  return {
    value: nextValue,
    cursor: selectionStart + marker.length,
  };
}

/**
 * Converts freeform text lines into structured topics (stripping bullet markers).
 */
export function freeformToTopics(
  content: string,
  createItemId: () => string,
): NoteTopicItem[] {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const items: NoteTopicItem[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const bullet = parseBulletLine(line);
    items.push({
      id: createItemId(),
      text: bullet ?? trimmed,
      checked: false,
    });
  }
  return items;
}

/**
 * Converts structured topics into freeform bullet lines (`- item`).
 */
export function topicsToFreeform(topics: NoteTopicItem[]): string {
  return topics
    .map((item) => item.text.trim())
    .filter(Boolean)
    .map((text) => `- ${text}`)
    .join('\n');
}

export function getNoteDisplayTitle(note: Note): string {
  if (note.title.trim()) return note.title.trim();
  if (note.format === 'topics') {
    const first = note.topics.find((t) => t.text.trim());
    if (first) return first.text.trim().slice(0, 60);
    return 'Lista de tópicos';
  }
  const firstLine = note.content
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => parseBulletLine(l) ?? l.trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 60) : 'Nota sem título';
}

export function countNoteLinks(note: Note): number {
  const texts =
    note.format === 'topics'
      ? note.topics.map((t) => t.text)
      : [note.content];
  let count = 0;
  for (const txt of texts) {
    for (const token of tokenizeTextWithLinks(txt)) {
      if (token.type === 'link') count += 1;
    }
  }
  return count;
}

export function formatNoteShareText(note: Note): string {
  const parts: string[] = [];
  if (note.title.trim()) {
    parts.push(note.title.trim());
  }
  if (note.format === 'topics') {
    const lines = note.topics
      .filter((item) => item.text.trim())
      .map((item) => `${item.checked ? '[x]' : '[ ]'} ${item.text.trim()}`);
    if (lines.length > 0) parts.push(lines.join('\n'));
  } else if (note.content.trim()) {
    parts.push(note.content.trim());
  }
  return parts.join('\n\n');
}

export function formatRelativeDatePtBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
