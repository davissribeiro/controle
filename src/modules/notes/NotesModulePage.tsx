import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  KeyRound,
  ListTodo,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  StickyNote,
  X,
} from 'lucide-react';
import { subscribeStorageChanges } from '@/core/storage/events';
import { shareSummaryText } from '@/core/platform/share';
import type { Note, NoteFormat } from '@/core/types/entities';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  cn,
} from '@/components/ui/primitives';
import { PrivateLockGate } from '@/components/security/PrivateLockGate';
import {
  matchesNoteQuery,
  notesRepository,
  type SaveNoteInput,
} from './repository';
import { formatNoteShareText, getNoteDisplayTitle } from './utils';
import { NoteCard } from './components/NoteCard';
import { NoteEditorModal } from './components/NoteEditorModal';

type NotesTab = 'public' | 'private';
type FormatFilter = 'all' | NoteFormat;

const TABS: Array<{ id: NotesTab; label: string; icon: typeof StickyNote }> = [
  { id: 'public', label: 'Notas', icon: StickyNote },
  { id: 'private', label: 'Privadas', icon: Lock },
];

const FORMAT_FILTERS: Array<{ id: FormatFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'text', label: 'Texto livre' },
  { id: 'topics', label: 'Tópicos' },
];

function NotesListSection({
  notes,
  isPrivateTab,
  loading,
  search,
  onSearchChange,
  formatFilter,
  onFormatFilterChange,
  onCreateNew,
  onEdit,
  onTogglePin,
  onToggleTopicCheck,
  onTogglePrivacy,
  onShare,
  onDelete,
}: {
  notes: Note[];
  isPrivateTab: boolean;
  loading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  formatFilter: FormatFilter;
  onFormatFilterChange: (value: FormatFilter) => void;
  onCreateNew: (format: NoteFormat) => void;
  onEdit: (note: Note) => void;
  onTogglePin: (note: Note) => Promise<void>;
  onToggleTopicCheck: (note: Note, topicId: string) => Promise<void>;
  onTogglePrivacy: (note: Note) => Promise<void>;
  onShare: (note: Note) => Promise<void>;
  onDelete: (note: Note) => Promise<void>;
}) {
  const filtered = useMemo(() => {
    return notes.filter((note) => {
      if (formatFilter !== 'all' && note.format !== formatFilter) return false;
      if (search.trim() && !matchesNoteQuery(note, search)) return false;
      return true;
    });
  }, [notes, formatFilter, search]);

  return (
    <div className="space-y-4">
      {/* Search + Format Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={isPrivateTab ? 'notes-private-search' : 'notes-public-search'}
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isPrivateTab
                ? 'Buscar nas notas privadas...'
                : 'Buscar nas suas notas...'
            }
            aria-label={
              isPrivateTab
                ? 'Buscar nas notas privadas'
                : 'Buscar nas suas notas'
            }
            className="w-full h-10 pl-9 pr-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
          />
          {search ? (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => onSearchChange('')}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] w-full sm:w-auto shrink-0"
          role="group"
          aria-label="Filtrar por formato"
        >
          {FORMAT_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              id={`notes-filter-${f.id}`}
              aria-pressed={formatFilter === f.id}
              onClick={() => onFormatFilterChange(f.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap',
                formatFilter === f.id
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <Card className="py-12 text-center text-sm text-[var(--text-muted)]">
          Carregando notas...
        </Card>
      ) : notes.length === 0 ? (
        <EmptyState
          icon={isPrivateTab ? Lock : StickyNote}
          title={
            isPrivateTab
              ? 'Nenhuma nota privada ainda'
              : 'Suas notas começam aqui'
          }
          description={
            isPrivateTab
              ? 'Guarde informações sensíveis em texto livre ou tópicos, protegidas pela mesma senha do Financeiro.'
              : 'Crie anotações rápidas em texto livre (com listas usando "-" ou ".") ou em tópicos, com links clicáveis.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                id={isPrivateTab ? 'notes-empty-new-private-text' : 'notes-empty-new-text'}
                onClick={() => onCreateNew('text')}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Texto livre</span>
              </Button>
              <Button
                variant="secondary"
                id={isPrivateTab ? 'notes-empty-new-private-topics' : 'notes-empty-new-topics'}
                onClick={() => onCreateNew('topics')}
              >
                <ListTodo className="w-4 h-4" aria-hidden="true" />
                <span>Tópicos</span>
              </Button>
            </div>
          }
        />
      ) : filtered.length === 0 ? (
        <Card className="py-10 text-center space-y-2">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Nenhuma nota encontrada com esse filtro
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Tente limpar a busca ou trocar o formato selecionado.
          </p>
          <div className="pt-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onSearchChange('');
                onFormatFilterChange('all');
              }}
            >
              Limpar filtros
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 min-w-0">
          {filtered.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              onEdit={onEdit}
              onTogglePin={onTogglePin}
              onToggleTopicCheck={onToggleTopicCheck}
              onTogglePrivacy={onTogglePrivacy}
              onShare={onShare}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function NotesModulePage() {
  const [activeTab, setActiveTab] = useState<NotesTab>('public');
  const [publicNotes, setPublicNotes] = useState<Note[]>([]);
  const [privateNotes, setPrivateNotes] = useState<Note[]>([]);
  const [privateUnlocked, setPrivateUnlocked] = useState(false);
  const [lockRevision, setLockRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  const [publicSearch, setPublicSearch] = useState('');
  const [privateSearch, setPrivateSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [editorDefaultFormat, setEditorDefaultFormat] =
    useState<NoteFormat>('text');
  const [editorDefaultPrivate, setEditorDefaultPrivate] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  const showFeedback = useCallback((msg: string) => {
    setFeedback(msg);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const loadPublic = useCallback(async () => {
    const rows = await notesRepository.listByPrivacy(false);
    setPublicNotes(rows);
    setLoading(false);
  }, []);

  const loadPrivate = useCallback(async () => {
    const rows = await notesRepository.listByPrivacy(true);
    setPrivateNotes(rows);
  }, []);

  useEffect(() => {
    void loadPublic();
    return subscribeStorageChanges((ev) => {
      if (ev.source === 'remote' && ev.storeName === 'notes') {
        void loadPublic();
        if (privateUnlocked) {
          void loadPrivate();
        }
      }
    });
  }, [loadPublic, loadPrivate, privateUnlocked]);

  // Only load private notes into React state while the Private tab is unlocked
  useEffect(() => {
    if (activeTab === 'private' && privateUnlocked) {
      void loadPrivate();
    } else {
      setPrivateNotes([]);
      setPrivateSearch('');
    }
  }, [activeTab, privateUnlocked, loadPrivate]);

  // Automatically re-lock private notes and close private editor when app moves to background
  useEffect(() => {
    if (!privateUnlocked) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        setPrivateUnlocked(false);
        setPrivateNotes([]);
        setPrivateSearch('');
        setLockRevision((n) => n + 1);
        setEditorOpen((open) => (open && activeTab === 'private' ? false : open));
        setEditingNote((current) => (current?.isPrivate ? null : current));
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [privateUnlocked, activeTab]);

  const refreshActive = async () => {
    await loadPublic();
    if (activeTab === 'private' && privateUnlocked) {
      await loadPrivate();
    }
  };

  const openNewNote = (format: NoteFormat = 'text') => {
    setEditingNote(null);
    setEditorDefaultFormat(format);
    setEditorDefaultPrivate(activeTab === 'private' && privateUnlocked);
    setEditorOpen(true);
  };

  const openEditNote = (note: Note) => {
    setEditingNote(note);
    setEditorDefaultFormat(note.format);
    setEditorDefaultPrivate(note.isPrivate);
    setEditorOpen(true);
  };

  const handleSaveNote = async (input: SaveNoteInput, editingId?: string) => {
    await notesRepository.save(input, editingId);
    await refreshActive();
    if (editingId) {
      showFeedback('Nota atualizada.');
    } else if (input.isPrivate && activeTab === 'public') {
      showFeedback('Nota salva na aba Privadas.');
    } else {
      showFeedback('Nota salva.');
    }
  };

  const handleTogglePin = async (note: Note) => {
    await notesRepository.togglePinned(note.id);
    await refreshActive();
  };

  const handleToggleTopicCheck = async (note: Note, topicId: string) => {
    const nextTopics = note.topics.map((t) =>
      t.id === topicId ? { ...t, checked: !t.checked } : t,
    );
    await notesRepository.save(
      {
        title: note.title,
        format: note.format,
        content: note.content,
        topics: nextTopics,
        isPrivate: note.isPrivate,
        pinned: note.pinned,
      },
      note.id,
    );
    await refreshActive();
  };

  const handleTogglePrivacy = async (note: Note) => {
    const nextPrivate = !note.isPrivate;
    await notesRepository.setPrivacy(note.id, nextPrivate);
    await refreshActive();
    showFeedback(
      nextPrivate
        ? 'Nota movida para a aba Privadas.'
        : 'Nota movida para a aba Notas.',
    );
  };

  const handleShareNote = async (note: Note) => {
    const text = formatNoteShareText(note);
    if (!text) return;
    const outcome = await shareSummaryText({
      title: getNoteDisplayTitle(note),
      text,
    });
    if (outcome === 'clipboard') {
      showFeedback('Nota copiada para a área de transferência.');
    } else if (outcome === 'unsupported') {
      showFeedback('Não foi possível copiar neste dispositivo.');
    }
  };

  const handleDeleteNote = async (note: Note) => {
    await notesRepository.remove(note.id);
    await refreshActive();
    showFeedback('Nota excluída.');
  };

  const handleTabChange = (nextTab: NotesTab) => {
    if (nextTab !== 'private') {
      setPrivateUnlocked(false);
    }
    setActiveTab(nextTab);
  };

  return (
    <div className="space-y-5 min-w-0">
      <PageHeader
        title="Notas"
        description="Anotações em texto livre ou tópicos, com listas automáticas, links clicáveis e área privada."
        actions={
          activeTab === 'public' || privateUnlocked ? (
            <Button
              id="notes-new-btn"
              onClick={() => openNewNote('text')}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Nova nota</span>
            </Button>
          ) : null
        }
      />

      {/* Subtabs: Notas | Privadas */}
      <div
        role="tablist"
        aria-label="Seções de Notas"
        className="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] w-full sm:w-fit"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`notes-tab-${tab.id}`}
              aria-selected={active}
              onClick={() => handleTabChange(tab.id)}
              className={cn(
                'flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors',
                active
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.id === 'public' && publicNotes.length > 0 ? (
                <span className="text-[11px] font-tabular px-1.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-muted)] leading-none">
                  {publicNotes.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Transient feedback banner */}
      {feedback ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-teal-300/80 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/85 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-teal-900 dark:text-teal-100 flex items-center justify-between gap-2 shadow-xs"
        >
          <span>{feedback}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-teal-200/60 dark:hover:bg-teal-900/80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Active Tab Content */}
      {activeTab === 'public' ? (
        <NotesListSection
          notes={publicNotes}
          isPrivateTab={false}
          loading={loading}
          search={publicSearch}
          onSearchChange={setPublicSearch}
          formatFilter={formatFilter}
          onFormatFilterChange={setFormatFilter}
          onCreateNew={openNewNote}
          onEdit={openEditNote}
          onTogglePin={handleTogglePin}
          onToggleTopicCheck={handleToggleTopicCheck}
          onTogglePrivacy={handleTogglePrivacy}
          onShare={handleShareNote}
          onDelete={handleDeleteNote}
        />
      ) : (
        <PrivateLockGate
          key={lockRevision}
          setupTitle="Proteger notas privadas"
          changeTitle="Alterar proteção privada"
          setupDescription="Escolha um PIN numérico ou padrão gráfico. A mesma senha protege Notas privadas e Investimentos."
          lockedTitle="Notas privadas bloqueadas"
          pinUnlockDescription="Digite o mesmo PIN definido no Financeiro para acessar suas notas privadas."
          patternUnlockDescription="Desenhe o mesmo padrão definido no Financeiro para acessar suas notas privadas."
          iconBgClassName="bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
          onUnlockedChange={setPrivateUnlocked}
        >
          {({ lockNow, openChangeLock }) => (
            <div className="space-y-4">
              <Card className="p-3.5 flex flex-wrap items-center justify-between gap-2.5 bg-teal-50/40 dark:bg-teal-950/25 border-teal-200/70 dark:border-teal-800/70">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--text-secondary)]">
                  <ShieldCheck
                    className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Área privada desbloqueada · bloqueia automaticamente ao sair
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    id="notes-change-lock-btn"
                    onClick={openChangeLock}
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Alterar senha</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    id="notes-lock-now-btn"
                    onClick={lockNow}
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Bloquear</span>
                  </Button>
                </div>
              </Card>

              <NotesListSection
                notes={privateNotes}
                isPrivateTab
                loading={false}
                search={privateSearch}
                onSearchChange={setPrivateSearch}
                formatFilter={formatFilter}
                onFormatFilterChange={setFormatFilter}
                onCreateNew={openNewNote}
                onEdit={openEditNote}
                onTogglePin={handleTogglePin}
                onToggleTopicCheck={handleToggleTopicCheck}
                onTogglePrivacy={handleTogglePrivacy}
                onShare={handleShareNote}
                onDelete={handleDeleteNote}
              />
            </div>
          )}
        </PrivateLockGate>
      )}

      <NoteEditorModal
        open={editorOpen}
        editingNote={editingNote}
        defaultFormat={editorDefaultFormat}
        defaultPrivate={editorDefaultPrivate}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveNote}
        onShare={handleShareNote}
      />
    </div>
  );
}
