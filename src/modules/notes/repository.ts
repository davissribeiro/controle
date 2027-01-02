import { createId, createRepository } from '@/core/storage/repository';
import type { Note, NoteFormat, NoteTopicItem } from '@/core/types/entities';

export const NOTE_TITLE_MAX_LENGTH = 200;
export const NOTE_CONTENT_MAX_LENGTH = 50_000;
export const NOTE_MAX_TOPICS = 300;
export const NOTE_TOPIC_TEXT_MAX_LENGTH = 1_000;

const baseRepo = createRepository('notes', 1);

export interface SaveNoteInput {
  title?: string;
  format: NoteFormat;
  content?: string;
  topics?: Array<{
    id?: string;
    text: string;
    checked?: boolean;
  }>;
  isPrivate?: boolean;
  pinned?: boolean;
}

function clampString(value: string | undefined, maxLen: number): string {
  if (!value) return '';
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

export function sanitizeNoteTopics(
  topics: SaveNoteInput['topics'],
): NoteTopicItem[] {
  if (!Array.isArray(topics)) return [];
  const cleaned: NoteTopicItem[] = [];
  for (const item of topics) {
    if (cleaned.length >= NOTE_MAX_TOPICS) break;
    if (!item || typeof item.text !== 'string') continue;
    const text = clampString(item.text.trim(), NOTE_TOPIC_TEXT_MAX_LENGTH);
    if (!text) continue;
    cleaned.push({
      id:
        typeof item.id === 'string' && item.id.trim().length > 0
          ? item.id.trim().slice(0, 128)
          : createId(),
      text,
      checked: Boolean(item.checked),
    });
  }
  return cleaned;
}

export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function normalizeSearchToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function matchesNoteQuery(note: Note, query: string): boolean {
  const needle = normalizeSearchToken(query);
  if (!needle) return true;

  if (normalizeSearchToken(note.title).includes(needle)) return true;
  if (normalizeSearchToken(note.content).includes(needle)) return true;
  return note.topics.some((topic) =>
    normalizeSearchToken(topic.text).includes(needle),
  );
}

export const notesRepository = {
  async listAll(): Promise<Note[]> {
    const rows = await baseRepo.list();
    return sortNotes(rows);
  },

  async listByPrivacy(isPrivate: boolean): Promise<Note[]> {
    const rows = await baseRepo.list();
    return sortNotes(rows.filter((note) => Boolean(note.isPrivate) === isPrivate));
  },

  async search(query: string, isPrivate: boolean): Promise<Note[]> {
    const scoped = await this.listByPrivacy(isPrivate);
    if (!query.trim()) return scoped;
    return scoped.filter((note) => matchesNoteQuery(note, query));
  },

  async getById(id: string): Promise<Note | null> {
    return baseRepo.getById(id);
  },

  async save(input: SaveNoteInput, editingId?: string): Promise<Note> {
    const format: NoteFormat = input.format === 'topics' ? 'topics' : 'text';
    const title = clampString(input.title?.trim(), NOTE_TITLE_MAX_LENGTH);
    const content = clampString(
      input.content?.replace(/\r\n?/g, '\n'),
      NOTE_CONTENT_MAX_LENGTH,
    );
    const topics = sanitizeNoteTopics(input.topics);
    const isPrivate = Boolean(input.isPrivate);
    const pinned = Boolean(input.pinned);

    if (editingId) {
      const updated = await baseRepo.update(editingId, {
        title,
        format,
        content,
        topics,
        isPrivate,
        pinned,
      });
      if (updated) return updated;
    }

    return baseRepo.create({
      title,
      format,
      content,
      topics,
      isPrivate,
      pinned,
    });
  },

  async togglePinned(id: string): Promise<Note | null> {
    const existing = await baseRepo.getById(id);
    if (!existing) return null;
    return baseRepo.update(id, { pinned: !existing.pinned });
  },

  async setPrivacy(id: string, isPrivate: boolean): Promise<Note | null> {
    const existing = await baseRepo.getById(id);
    if (!existing) return null;
    if (Boolean(existing.isPrivate) === isPrivate) return existing;
    return baseRepo.update(id, { isPrivate });
  },

  async remove(id: string): Promise<boolean> {
    return baseRepo.softDelete(id);
  },

  async countByPrivacy(isPrivate: boolean): Promise<number> {
    const rows = await this.listByPrivacy(isPrivate);
    return rows.length;
  },
};
