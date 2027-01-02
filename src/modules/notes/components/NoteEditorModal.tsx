import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  FileText,
  Link2,
  List,
  ListTodo,
  Lock,
  Pencil,
  Pin,
  Plus,
  Share2,
  X,
} from 'lucide-react';
import { createId } from '@/core/storage/repository';
import { sanitizeExternalUrl } from '@/core/platform/links';
import type { Note, NoteFormat, NoteTopicItem } from '@/core/types/entities';
import { Button, cn } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import {
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_MAX_TOPICS,
  NOTE_TITLE_MAX_LENGTH,
  NOTE_TOPIC_TEXT_MAX_LENGTH,
  type SaveNoteInput,
} from '../repository';
import {
  applyFreeformEnterKey,
  freeformToTopics,
  toggleBulletOnCurrentLine,
  topicsToFreeform,
} from '../utils';
import { FreeformNoteContent } from './NoteRichText';

interface NoteEditorModalProps {
  open: boolean;
  editingNote: Note | null;
  defaultFormat: NoteFormat;
  defaultPrivate: boolean;
  onClose: () => void;
  onSave: (input: SaveNoteInput, editingId?: string) => Promise<void>;
  onShare?: (note: Note) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20';

export function NoteEditorModal({
  open,
  editingNote,
  defaultFormat,
  defaultPrivate,
  onClose,
  onSave,
  onShare,
}: NoteEditorModalProps) {
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<NoteFormat>(defaultFormat);
  const [content, setContent] = useState('');
  const [topics, setTopics] = useState<NoteTopicItem[]>([]);
  const [newTopicText, setNewTopicText] = useState('');
  const [isPrivate, setIsPrivate] = useState(defaultPrivate);
  const [pinned, setPinned] = useState(false);

  const [previewMode, setPreviewMode] = useState(false);
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const nextTitle = editingNote?.title ?? '';
    const nextFormat = editingNote?.format ?? defaultFormat;
    const nextContent = editingNote?.content ?? '';
    const nextTopics = editingNote?.topics
      ? editingNote.topics.map((t) => ({ ...t }))
      : [];
    const nextPrivate = editingNote ? editingNote.isPrivate : defaultPrivate;
    const nextPinned = editingNote?.pinned ?? false;

    setTitle(nextTitle);
    setFormat(nextFormat);
    setContent(nextContent);
    setTopics(nextTopics);
    setNewTopicText('');
    setIsPrivate(nextPrivate);
    setPinned(nextPinned);
    setPreviewMode(false);
    setLinkBarOpen(false);
    setLinkUrlInput('');
    setLinkError(null);
    setError(null);
    setSaving(false);

    setInitialSnapshot(
      JSON.stringify({
        title: nextTitle,
        format: nextFormat,
        content: nextContent,
        topics: nextTopics,
        isPrivate: nextPrivate,
        pinned: nextPinned,
      }),
    );
  }, [open, editingNote, defaultFormat, defaultPrivate]);

  const isDirty = useMemo(() => {
    if (!open || !initialSnapshot) return false;
    return (
      JSON.stringify({
        title,
        format,
        content,
        topics,
        isPrivate,
        pinned,
      }) !== initialSnapshot || newTopicText.trim().length > 0
    );
  }, [
    open,
    initialSnapshot,
    title,
    format,
    content,
    topics,
    isPrivate,
    pinned,
    newTopicText,
  ]);

  const handleSwitchFormat = (nextFormat: NoteFormat) => {
    if (nextFormat === format) return;
    setPreviewMode(false);
    setLinkBarOpen(false);
    setLinkError(null);

    if (nextFormat === 'topics' && topics.length === 0 && content.trim()) {
      setTopics(freeformToTopics(content, createId));
    } else if (nextFormat === 'text' && !content.trim() && topics.length > 0) {
      setContent(topicsToFreeform(topics));
    }
    setFormat(nextFormat);
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const form = e.currentTarget.form;
      if (form && typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      }
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey || e.altKey) {
      return;
    }
    const target = e.currentTarget;
    const result = applyFreeformEnterKey(
      content,
      target.selectionStart,
      target.selectionEnd,
    );
    if (!result) return;

    e.preventDefault();
    setContent(result.value);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = result.cursor;
        textareaRef.current.selectionEnd = result.cursor;
      }
    });
  };

  const handleToggleBullet = () => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : content.length;
    const result = toggleBulletOnCurrentLine(content, start, '- ');
    setContent(result.value);
    setPreviewMode(false);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.selectionStart = result.cursor;
        textareaRef.current.selectionEnd = result.cursor;
      }
    });
  };

  const handleInsertLink = () => {
    setLinkError(null);
    const safeUrl = sanitizeExternalUrl(linkUrlInput);
    if (!safeUrl) {
      setLinkError('Informe um link válido começando com https:// ou www.');
      return;
    }

    const el = textareaRef.current;
    const start = el ? el.selectionStart : content.length;
    const end = el ? el.selectionEnd : content.length;
    const prefix = start > 0 && !/\s$/.test(content.slice(0, start)) ? ' ' : '';
    const inserted = `${prefix}${safeUrl}`;
    const nextValue =
      content.slice(0, start) + inserted + content.slice(end);
    const nextCursor = start + inserted.length;

    setContent(nextValue);
    setLinkUrlInput('');
    setLinkBarOpen(false);
    setPreviewMode(false);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.selectionStart = nextCursor;
        textareaRef.current.selectionEnd = nextCursor;
      }
    });
  };

  const handleAddTopic = () => {
    const trimmed = newTopicText.trim();
    if (!trimmed) return;
    if (topics.length >= NOTE_MAX_TOPICS) {
      setError(`Limite máximo de ${NOTE_MAX_TOPICS} tópicos por nota.`);
      return;
    }
    setError(null);
    setTopics((prev) => [
      ...prev,
      {
        id: createId(),
        text: trimmed.slice(0, NOTE_TOPIC_TEXT_MAX_LENGTH),
        checked: false,
      },
    ]);
    setNewTopicText('');
  };

  const handleUpdateTopicText = (id: string, text: string) => {
    setTopics((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, text: text.slice(0, NOTE_TOPIC_TEXT_MAX_LENGTH) }
          : item,
      ),
    );
  };

  const handleToggleTopic = (id: string) => {
    setTopics((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    );
  };

  const handleMoveTopic = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= topics.length) return;
    setTopics((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleRemoveTopic = (id: string) => {
    setTopics((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    let finalTopics = topics;
    if (format === 'topics' && newTopicText.trim()) {
      finalTopics = [
        ...topics,
        {
          id: createId(),
          text: newTopicText.trim().slice(0, NOTE_TOPIC_TEXT_MAX_LENGTH),
          checked: false,
        },
      ];
    }

    const nonEmptyTopics = finalTopics.filter((t) => t.text.trim().length > 0);
    const hasTitle = title.trim().length > 0;
    const hasContent =
      format === 'text' ? content.trim().length > 0 : nonEmptyTopics.length > 0;

    if (!hasTitle && !hasContent) {
      setError(
        format === 'topics'
          ? 'Adicione um título ou pelo menos um tópico antes de salvar.'
          : 'Escreva um título ou algum conteúdo antes de salvar.',
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          format,
          content: format === 'text' ? content : '',
          topics: format === 'topics' ? nonEmptyTopics : [],
          isPrivate,
          pinned,
        },
        editingNote?.id,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível salvar a nota.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingNote ? 'Editar nota' : 'Nova nota'}
      subtitle={
        isPrivate
          ? 'Salva na aba Privadas (protegida pela sua senha)'
          : 'Sincronizada automaticamente com seu Controle'
      }
      titleId="note-editor-modal-title"
      isDirty={isDirty}
      maxWidthClass="sm:max-w-xl"
      bodyClassName="p-4 sm:p-5 space-y-4"
      footer={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {editingNote && onShare ? (
              <Button
                variant="ghost"
                size="sm"
                id="note-editor-share-btn"
                onClick={() => void onShare(editingNote)}
                aria-label="Copiar ou compartilhar nota"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Copiar</span>
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="note-editor-form"
              id="note-save-btn"
              disabled={saving}
            >
              {saving ? 'Salvando...' : editingNote ? 'Salvar alterações' : 'Salvar nota'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="note-editor-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Format Switch */}
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Formato da nota">
          <button
            type="button"
            id="note-format-text"
            aria-pressed={format === 'text'}
            onClick={() => handleSwitchFormat('text')}
            className={cn(
              'flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-medium cursor-pointer transition-colors',
              format === 'text'
                ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>Texto livre</span>
          </button>
          <button
            type="button"
            id="note-format-topics"
            aria-pressed={format === 'topics'}
            onClick={() => handleSwitchFormat('topics')}
            className={cn(
              'flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-medium cursor-pointer transition-colors',
              format === 'topics'
                ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <ListTodo className="w-4 h-4" aria-hidden="true" />
            <span>Tópicos</span>
          </button>
        </div>

        {/* Title */}
        <div className="space-y-1.5">
          <label
            htmlFor="note-title-input"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Título (opcional)
          </label>
          <input
            id="note-title-input"
            type="text"
            maxLength={NOTE_TITLE_MAX_LENGTH}
            placeholder={
              format === 'topics'
                ? 'Ex.: Lista de viagem, Ideias...'
                : 'Ex.: Anotações da semana...'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        {/* Body: Freeform or Topics */}
        {format === 'text' ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="note-content-textarea"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Conteúdo
              </label>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  id="note-toolbar-bullet"
                  onClick={handleToggleBullet}
                  title="Inserir ou remover item de lista na linha atual"
                  className="inline-flex items-center gap-1 min-h-8 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lista</span>
                </button>
                <button
                  type="button"
                  id="note-toolbar-link"
                  onClick={() => {
                    setLinkBarOpen((v) => !v);
                    setLinkError(null);
                  }}
                  title="Inserir link"
                  className={cn(
                    'inline-flex items-center gap-1 min-h-8 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                    linkBarOpen
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]',
                  )}
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Link</span>
                </button>
                <button
                  type="button"
                  id="note-toolbar-preview"
                  onClick={() => setPreviewMode((v) => !v)}
                  aria-pressed={previewMode}
                  className={cn(
                    'inline-flex items-center gap-1 min-h-8 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                    previewMode
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]',
                  )}
                >
                  {previewMode ? (
                    <>
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Visualizar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {linkBarOpen ? (
              <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    id="note-link-input"
                    type="url"
                    placeholder="https://exemplo.com"
                    value={linkUrlInput}
                    onChange={(e) => setLinkUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleInsertLink();
                      }
                    }}
                    className={cn(INPUT_CLASS, 'py-1.5')}
                  />
                  <Button
                    size="sm"
                    id="note-link-insert-btn"
                    onClick={handleInsertLink}
                  >
                    Inserir
                  </Button>
                </div>
                {linkError ? (
                  <p className="text-xs text-[var(--danger-primary)]">{linkError}</p>
                ) : null}
              </div>
            ) : null}

            {previewMode ? (
              <div
                id="note-freeform-preview"
                className="min-h-[150px] sm:min-h-[190px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5"
              >
                <FreeformNoteContent content={content} />
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                id="note-content-textarea"
                rows={7}
                maxLength={NOTE_CONTENT_MAX_LENGTH}
                placeholder={'Escreva livremente...\n\nDica: use "-" ou "." no início da linha para criar uma lista e cole links (https://...) normalmente.'}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                className={cn(INPUT_CLASS, 'resize-y min-h-[150px] sm:min-h-[190px] leading-relaxed')}
              />
            )}
            <div className="flex items-start justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <p>
                Use <code>- </code> ou <code>. </code> no início da linha para lista (Enter continua). Links <code>https://</code> ficam clicáveis.
              </p>
              {content.length > NOTE_CONTENT_MAX_LENGTH * 0.85 ? (
                <span className="font-tabular shrink-0">
                  {content.length.toLocaleString('pt-BR')}/{NOTE_CONTENT_MAX_LENGTH.toLocaleString('pt-BR')}
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Tópicos ({topics.length})
              </span>
              <span className="text-[11px] text-[var(--text-muted)] text-right">
                Links nos itens ficam clicáveis
              </span>
            </div>

            {topics.length > 0 ? (
              <ul className="space-y-2">
                {topics.map((item, idx) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-1.5 min-w-0"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={Boolean(item.checked)}
                      aria-label={`Marcar tópico ${idx + 1}`}
                      onClick={() => handleToggleTopic(item.id)}
                      className={cn(
                        'w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                        item.checked
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                          : 'border-[var(--border-strong)] bg-[var(--surface-canvas)]',
                      )}
                    >
                      {item.checked ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : null}
                    </button>

                    <input
                      type="text"
                      aria-label={`Texto do tópico ${idx + 1}`}
                      value={item.text}
                      maxLength={NOTE_TOPIC_TEXT_MAX_LENGTH}
                      onChange={(e) =>
                        handleUpdateTopicText(item.id, e.target.value)
                      }
                      className={cn(
                        INPUT_CLASS,
                        'py-1.5 flex-1 min-w-0',
                        item.checked && 'line-through text-[var(--text-muted)]',
                      )}
                    />

                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        aria-label={`Subir tópico ${idx + 1}`}
                        disabled={idx === 0}
                        onClick={() => handleMoveTopic(idx, -1)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Descer tópico ${idx + 1}`}
                        disabled={idx === topics.length - 1}
                        onClick={() => handleMoveTopic(idx, 1)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover tópico ${idx + 1}`}
                        onClick={() => handleRemoveTopic(item.id)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-primary)] cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}

            {/* Quick Add Topic */}
            <div className="flex items-center gap-2">
              <input
                id="note-new-topic-input"
                type="text"
                maxLength={NOTE_TOPIC_TEXT_MAX_LENGTH}
                placeholder="Novo tópico (Enter para incluir)..."
                value={newTopicText}
                onChange={(e) => setNewTopicText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTopic();
                  }
                }}
                className={cn(INPUT_CLASS, 'flex-1 min-w-0')}
              />
              <Button
                variant="secondary"
                size="md"
                id="note-add-topic-btn"
                onClick={handleAddTopic}
                aria-label="Adicionar tópico"
                className="shrink-0 px-3 sm:px-4"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Adicionar</span>
              </Button>
            </div>
          </div>
        )}

        {/* Basic Flags: Pin + Privacy */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            id="note-toggle-pinned"
            aria-pressed={pinned}
            onClick={() => setPinned((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors',
              pinned
                ? 'bg-teal-50 border-teal-300 text-teal-800 dark:bg-teal-950/60 dark:border-teal-700 dark:text-teal-200'
                : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
            )}
          >
            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pinned ? 'Fixada no topo' : 'Fixar no topo'}</span>
          </button>

          <button
            type="button"
            id="note-toggle-private"
            aria-pressed={isPrivate}
            onClick={() => setIsPrivate((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors',
              isPrivate
                ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/60 dark:border-amber-700 dark:text-amber-200'
                : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
            )}
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isPrivate ? 'Nota privada' : 'Tornar privada'}</span>
          </button>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)]"
          >
            {error}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
