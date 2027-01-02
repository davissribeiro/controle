import { useState } from 'react';
import {
  Check,
  FileText,
  Link2,
  ListTodo,
  Lock,
  LockOpen,
  Pencil,
  Pin,
  Share2,
  Trash2,
} from 'lucide-react';
import type { Note } from '@/core/types/entities';
import { Badge, Button, Card, cn } from '@/components/ui/primitives';
import {
  countNoteLinks,
  formatRelativeDatePtBr,
  getNoteDisplayTitle,
} from '../utils';
import { FreeformNoteContent, LinkedText } from './NoteRichText';

interface NoteCardProps {
  note: Note;
  onEdit: (note: Note) => void;
  onTogglePin: (note: Note) => Promise<void>;
  onToggleTopicCheck: (note: Note, topicId: string) => Promise<void>;
  onTogglePrivacy: (note: Note) => Promise<void>;
  onShare: (note: Note) => Promise<void>;
  onDelete: (note: Note) => Promise<void>;
}

const MAX_PREVIEW_TOPICS = 6;

export function NoteCard({
  note,
  onEdit,
  onTogglePin,
  onToggleTopicCheck,
  onTogglePrivacy,
  onShare,
  onDelete,
}: NoteCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyDelete, setBusyDelete] = useState(false);

  const displayTitle = getNoteDisplayTitle(note);
  const linkCount = countNoteLinks(note);
  const updatedLabel = formatRelativeDatePtBr(note.updatedAt);

  const visibleTopics = note.topics.slice(0, MAX_PREVIEW_TOPICS);
  const hiddenTopicsCount = Math.max(0, note.topics.length - visibleTopics.length);
  const completedTopicsCount = note.topics.filter((t) => t.checked).length;

  const handleConfirmDelete = async () => {
    setBusyDelete(true);
    try {
      await onDelete(note);
    } finally {
      setBusyDelete(false);
      setConfirmDelete(false);
    }
  };

  return (
    <Card
      id={`note-card-${note.id}`}
      className={cn(
        'flex flex-col justify-between gap-3 p-4 min-w-0 transition-colors',
        note.pinned &&
          'border-teal-300/80 dark:border-teal-700/70 bg-teal-50/20 dark:bg-teal-950/15',
      )}
    >
      <div className="space-y-3 min-w-0">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onEdit(note)}
            className="text-left min-w-0 flex-1 group cursor-pointer focus:outline-none py-0.5"
          >
            <h3 className="text-[15px] sm:text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors break-words [overflow-wrap:anywhere] leading-snug">
              {displayTitle}
            </h3>
          </button>

          <button
            type="button"
            id={`note-pin-btn-${note.id}`}
            onClick={() => void onTogglePin(note)}
            aria-label={note.pinned ? 'Desafixar nota' : 'Fixar nota no topo'}
            aria-pressed={note.pinned}
            title={note.pinned ? 'Desafixar' : 'Fixar no topo'}
            className={cn(
              'p-2 -mr-1 -mt-1 rounded-xl shrink-0 cursor-pointer transition-colors',
              note.pinned
                ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
            )}
          >
            <Pin className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Metadata pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {note.pinned ? (
            <Badge tone="teal">
              <Pin className="w-3 h-3" aria-hidden="true" />
              <span>Fixada</span>
            </Badge>
          ) : null}

          <Badge tone={note.format === 'topics' ? 'sky' : 'neutral'}>
            {note.format === 'topics' ? (
              <ListTodo className="w-3 h-3" aria-hidden="true" />
            ) : (
              <FileText className="w-3 h-3" aria-hidden="true" />
            )}
            <span>
              {note.format === 'topics'
                ? `Tópicos (${completedTopicsCount}/${note.topics.length})`
                : 'Texto livre'}
            </span>
          </Badge>

          {linkCount > 0 ? (
            <Badge tone="neutral">
              <Link2 className="w-3 h-3" aria-hidden="true" />
              <span>
                {linkCount} {linkCount === 1 ? 'link' : 'links'}
              </span>
            </Badge>
          ) : null}

          {note.isPrivate ? (
            <Badge tone="amber">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Privada</span>
            </Badge>
          ) : null}
        </div>

        {/* Body */}
        {note.format === 'text' ? (
          <div
            onClick={() => onEdit(note)}
            className="cursor-pointer min-w-0 rounded-lg focus-within:outline-none"
          >
            <FreeformNoteContent content={note.content} compact />
          </div>
        ) : (
          <div className="space-y-1.5 min-w-0">
            {visibleTopics.length === 0 ? (
              <p className="text-xs italic text-[var(--text-muted)]">
                Nenhum tópico adicionado.
              </p>
            ) : (
              <ul className="space-y-2">
                {visibleTopics.map((topic) => (
                  <li
                    key={topic.id}
                    className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)] min-w-0"
                  >
                    <button
                      type="button"
                      id={`note-topic-check-${note.id}-${topic.id}`}
                      role="checkbox"
                      aria-checked={Boolean(topic.checked)}
                      aria-label={`Marcar tópico: ${topic.text}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleTopicCheck(note, topic.id);
                      }}
                      className={cn(
                        'mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                        topic.checked
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                          : 'border-[var(--border-strong)] bg-[var(--surface-canvas)] hover:border-[var(--accent-primary)]',
                      )}
                    >
                      {topic.checked ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : null}
                    </button>
                    <span
                      className={cn(
                        'min-w-0 flex-1 break-words [overflow-wrap:anywhere] leading-snug pt-0.5',
                        topic.checked && 'line-through text-[var(--text-muted)]',
                      )}
                    >
                      <LinkedText text={topic.text} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {hiddenTopicsCount > 0 ? (
              <button
                type="button"
                onClick={() => onEdit(note)}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer pt-1"
              >
                +{hiddenTopicsCount}{' '}
                {hiddenTopicsCount === 1 ? 'tópico restante' : 'tópicos restantes'}
              </button>
            ) : null}
          </div>
        )}
      </div>

      {/* Footer / Actions */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
        {confirmDelete ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--danger-primary)]">
              Excluir esta nota?
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                disabled={busyDelete}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="sm"
                id={`note-confirm-delete-${note.id}`}
                onClick={() => void handleConfirmDelete()}
                disabled={busyDelete}
              >
                Excluir
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span
              title={updatedLabel ? `Atualizada ${updatedLabel}` : undefined}
              className="text-[11px] text-[var(--text-muted)] font-tabular whitespace-nowrap shrink-0"
            >
              {updatedLabel ? (
                <>
                  <span className="hidden sm:inline">Atualizada </span>
                  {updatedLabel}
                </>
              ) : (
                ''
              )}
            </span>
            <div className="flex items-center gap-0.5 -mr-1 shrink-0">
              <button
                type="button"
                id={`note-privacy-btn-${note.id}`}
                onClick={() => void onTogglePrivacy(note)}
                aria-label={
                  note.isPrivate
                    ? 'Mover para Notas comuns'
                    : 'Mover para Notas privadas'
                }
                title={
                  note.isPrivate
                    ? 'Mover para Notas'
                    : 'Mover para Privadas'
                }
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {note.isPrivate ? (
                  <LockOpen className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                id={`note-share-btn-${note.id}`}
                onClick={() => void onShare(note)}
                aria-label="Compartilhar ou copiar nota"
                title="Compartilhar / copiar"
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                id={`note-edit-btn-${note.id}`}
                onClick={() => onEdit(note)}
                aria-label="Editar nota"
                title="Editar"
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                id={`note-delete-btn-${note.id}`}
                onClick={() => setConfirmDelete(true)}
                aria-label="Excluir nota"
                title="Excluir"
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-primary)] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
