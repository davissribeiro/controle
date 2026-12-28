import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarDays,
  Check,
  Clock,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Appointment } from '@/core/types/entities';
import { subscribeStorageChanges } from '@/core/storage/events';
import type { NotificationPermissionState } from '@/core/notifications/types';
import {
  isNativeNotificationPlatform,
  notificationScheduler,
} from '@/core/notifications';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  cn,
} from '@/components/ui/primitives';
import { appointmentsRepository, type SaveAppointmentInput } from './repository';
import {
  formatAppointmentDatePtBr,
  formatAppointmentShortDatePtBr,
  formatReminderLabel,
  getTodayIsoDate,
  isPastAppointment,
} from './utils';
import { AppointmentCalendar } from './components/AppointmentCalendar';
import { AppointmentForm } from './components/AppointmentForm';

type AppointmentsTab = 'calendar' | 'list';
type StatusFilter = 'pending' | 'all' | 'completed';

export function AppointmentsModulePage() {
  const today = getTodayIsoDate();
  const nowDate = new Date();
  const isNativeNotifications = isNativeNotificationPlatform();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AppointmentsTab>('calendar');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [search, setSearch] = useState('');

  const [viewYear, setViewYear] = useState(nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);

  const [formOpen, setFormOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);
  const [defaultFormDate, setDefaultFormDate] = useState(today);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [permission, setPermission] =
    useState<NotificationPermissionState>('default');

  const loadAppointments = useCallback(async () => {
    const data = await appointmentsRepository.listSortedAsc();
    setAppointments(data);
    setLoading(false);
    void appointmentsRepository.syncReminders(data);
  }, []);

  useEffect(() => {
    void loadAppointments();
    notificationScheduler
      .getPermission()
      .then(setPermission)
      .catch(() => setPermission('unsupported'));
    return subscribeStorageChanges((ev) => {
      if (ev.source === 'remote' && ev.storeName === 'appointments') {
        void loadAppointments();
      }
    });
  }, [loadAppointments]);

  const handleRequestNotifications = async () => {
    const result = await notificationScheduler.requestPermission();
    setPermission(result);
    if (result === 'granted') {
      await appointmentsRepository.syncReminders(appointments);
    }
  };

  const selectedDayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedDate],
  );

  const filteredListAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (statusFilter === 'pending' && appt.completed) return false;
      if (statusFilter === 'completed' && !appt.completed) return false;
      if (!q) return true;
      const haystack = `${appt.title} ${appt.notes ?? ''} ${appt.date}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [appointments, statusFilter, search]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, Appointment[]>();
    for (const appt of filteredListAppointments) {
      const list = groups.get(appt.date) ?? [];
      list.push(appt);
      groups.set(appt.date, list);
    }
    return [...groups.entries()];
  }, [filteredListAppointments]);

  const openNewForm = (date = selectedDate) => {
    setEditingAppt(null);
    setDefaultFormDate(date);
    setFormOpen(true);
  };

  const openEditForm = (appt: Appointment) => {
    setEditingAppt(appt);
    setDefaultFormDate(appt.date);
    setFormOpen(true);
  };

  const handleSave = async (
    input: SaveAppointmentInput,
    editingId?: string,
  ) => {
    await appointmentsRepository.save(input, editingId);
    setSelectedDate(input.date);
    const [y, m] = input.date.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    await loadAppointments();
  };

  const handleToggleCompleted = async (id: string) => {
    await appointmentsRepository.toggleCompleted(id);
    await loadAppointments();
  };

  const handleConfirmDelete = async (id: string) => {
    await appointmentsRepository.remove(id);
    setPendingDeleteId(null);
    await loadAppointments();
  };

  const handleJumpToday = () => {
    const d = new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(getTodayIsoDate());
  };

  const renderAppointmentItem = (appt: Appointment) => {
    const isDeleting = pendingDeleteId === appt.id;
    const isLate = !appt.completed && isPastAppointment(appt);
    const enabledReminders = appt.reminders.filter((r) => r.enabled);

    return (
      <div
        key={appt.id}
        className={cn(
          'rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex items-start gap-3 transition-colors',
          appt.completed && 'opacity-70',
        )}
      >
        <button
          type="button"
          aria-label={
            appt.completed
              ? `Reabrir ${appt.title}`
              : `Concluir ${appt.title}`
          }
          onClick={() => handleToggleCompleted(appt.id)}
          className={cn(
            'mt-0.5 w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer',
            appt.completed
              ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
              : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]',
          )}
        >
          {appt.completed ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : null}
        </button>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold font-tabular px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200">
              <Clock className="w-3 h-3" aria-hidden="true" />
              {appt.time}
            </span>
            <h3
              className={cn(
                'text-sm sm:text-base font-semibold text-[var(--text-primary)]',
                appt.completed && 'line-through',
              )}
            >
              {appt.title}
            </h3>
            {isLate ? <Badge tone="rose">Passado</Badge> : null}
          </div>

          {appt.notes ? (
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {appt.notes}
            </p>
          ) : null}

          {enabledReminders.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {enabledReminders.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                >
                  <Bell className="w-3 h-3 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  {formatReminderLabel(r)}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isDeleting ? (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleConfirmDelete(appt.id)}
              >
                Confirmar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPendingDeleteId(null)}
              >
                Cancelar
              </Button>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label={`Editar ${appt.title}`}
                onClick={() => openEditForm(appt)}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Excluir ${appt.title}`}
                onClick={() => setPendingDeleteId(appt.id)}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger-primary)] hover:bg-[var(--danger-soft)] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compromissos"
        description="Organize sua agenda no calendário com observações e múltiplos lembretes configuráveis."
        actions={
          <Button id="appt-new-btn" onClick={() => openNewForm(selectedDate)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Novo compromisso</span>
          </Button>
        }
      />

      {/* Tabs & Notification Permission */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Visualizações de compromissos"
          className="inline-flex rounded-xl p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] self-start"
        >
          <button
            type="button"
            role="tab"
            id="appt-tab-calendar"
            aria-selected={activeTab === 'calendar'}
            onClick={() => setActiveTab('calendar')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
              activeTab === 'calendar'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <CalendarDays className="w-4 h-4" aria-hidden="true" />
            <span>Calendário</span>
          </button>
          <button
            type="button"
            role="tab"
            id="appt-tab-list"
            aria-selected={activeTab === 'list'}
            onClick={() => setActiveTab('list')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer',
              activeTab === 'list'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <List className="w-4 h-4" aria-hidden="true" />
            <span>Próximos</span>
          </button>
        </div>

        {permission === 'default' ? (
          <Button
            variant="secondary"
            size="sm"
            id="appt-enable-notifications"
            onClick={handleRequestNotifications}
            className="self-start sm:self-auto"
          >
            <Bell className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>
              {isNativeNotifications
                ? 'Ativar notificações locais'
                : 'Ativar alertas no navegador'}
            </span>
          </Button>
        ) : permission === 'granted' ? (
          <Badge tone="sky">
            <Bell className="w-3 h-3" aria-hidden="true" />
            {isNativeNotifications
              ? 'Notificações locais ativas'
              : 'Alertas ativos com aba aberta'}
          </Badge>
        ) : permission === 'denied' ? (
          <Badge>
            <BellOff className="w-3 h-3" aria-hidden="true" />
            {isNativeNotifications
              ? 'Notificações desativadas no sistema'
              : 'Alertas bloqueados no navegador'}
          </Badge>
        ) : null}
      </div>

      {loading ? (
        <Card className="py-12 text-center text-sm text-[var(--text-muted)]">
          Carregando compromissos...
        </Card>
      ) : activeTab === 'calendar' ? (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] items-start">
          <AppointmentCalendar
            year={viewYear}
            monthIndex={viewMonth}
            selectedDate={selectedDate}
            appointments={appointments}
            onChangeMonth={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
            onSelectDate={setSelectedDate}
            onJumpToday={handleJumpToday}
          />

          <section aria-label="Compromissos do dia selecionado" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {formatAppointmentDatePtBr(selectedDate)}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {selectedDayAppointments.length}{' '}
                  {selectedDayAppointments.length === 1
                    ? 'compromisso neste dia'
                    : 'compromissos neste dia'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                id="appt-add-for-day-btn"
                onClick={() => openNewForm(selectedDate)}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Adicionar</span>
              </Button>
            </div>

            {selectedDayAppointments.length === 0 ? (
              <Card className="py-8 text-center space-y-2">
                <p className="text-sm text-[var(--text-secondary)]">
                  Nenhum compromisso marcado para esta data.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openNewForm(selectedDate)}
                >
                  Agendar neste dia
                </Button>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {selectedDayAppointments.map(renderAppointmentItem)}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="appt-search"
                type="search"
                placeholder="Buscar título ou observação..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-9 pr-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['pending', 'Pendentes'],
                  ['all', 'Todos'],
                  ['completed', 'Concluídos'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer border',
                    statusFilter === key
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                      : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {groupedByDate.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              accent="sky"
              title="Nenhum compromisso encontrado"
              description="Adicione compromissos com observações e múltiplos lembretes para acompanhar tudo pela agenda ou por aqui."
              action={
                <Button onClick={() => openNewForm(today)}>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Criar compromisso</span>
                </Button>
              }
            />
          ) : (
            <div className="space-y-5">
              {groupedByDate.map(([dateKey, items]) => (
                <section key={dateKey} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {formatAppointmentShortDatePtBr(dateKey)}
                    </h2>
                    {dateKey === today ? <Badge tone="teal">Hoje</Badge> : null}
                  </div>
                  <div className="space-y-2.5">
                    {items.map(renderAppointmentItem)}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      <AppointmentForm
        open={formOpen}
        initialAppointment={editingAppt}
        defaultDate={defaultFormDate}
        onClose={() => setFormOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
