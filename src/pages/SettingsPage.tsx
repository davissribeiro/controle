import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { moduleRegistry } from '@/core/modules/registry';
import { usePreferences } from '@/core/preferences/PreferencesContext';
import { useSync } from '@/core/sync/SyncContext';
import type { ThemeMode } from '@/core/types/entities';
import {
  formatMonthKeyPtBr,
  getCurrentMonthKey,
  sanitizeCycleStartDay,
} from '@/modules/finance/utils';
import {
  Badge,
  Button,
  Card,
  MODULE_ACCENT_STYLES,
  PageHeader,
  cn,
} from '@/components/ui/primitives';

const THEME_OPTIONS: Array<{
  value: ThemeMode;
  label: string;
  icon: LucideIcon;
}> = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

export function SettingsPage() {
  const {
    preferences,
    setTheme,
    toggleModule,
    isModuleEnabled,
    setFinanceCycleStartDay,
  } = usePreferences();
  const {
    configured,
    user,
    signingIn,
    authError,
    standaloneAuthUrl,
    sync,
    signInWithGoogle,
    signOut,
    syncNow,
  } = useSync();

  const allModules = useMemo(() => moduleRegistry.getAll(), []);
  const cycleStartDay = sanitizeCycleStartDay(preferences.financeCycleStartDay);
  const currentCycleMonthLabel = useMemo(
    () => formatMonthKeyPtBr(getCurrentMonthKey(new Date(), cycleStartDay)),
    [cycleStartDay],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações"
        description="Ajuste a aparência, escolha as áreas ativas e configure backup ou sincronização opcional."
      />

      {/* Appearance */}
      <Card className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Aparência
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Escolha entre tema claro, escuro ou acompanhe o padrão do dispositivo.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Selecionar tema"
          className="grid grid-cols-3 gap-2.5 max-w-md"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = preferences.theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                id={`theme-option-${option.value}`}
                aria-checked={selected}
                onClick={() => setTheme(option.value)}
                className={cn(
                  'flex flex-col items-center justify-center gap-2 py-3 px-3 rounded-xl border text-sm font-medium cursor-pointer',
                  selected
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                    : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]',
                )}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Finance Cycle Start Day */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CalendarClock
                className="w-4 h-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Virada do mês no Financeiro
              </h2>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Defina o dia de fechamento/virada do seu ciclo financeiro (ex.: dia 04 para o cartão). Antes desse dia, gastos e acertos continuam abrindo no mês anterior.
            </p>
          </div>
          <Badge tone="teal">Mês ativo: {currentCycleMonthLabel}</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="settings-finance-cycle-day"
            className="text-sm font-medium text-[var(--text-primary)]"
          >
            Dia de virada (1 a 28):
          </label>
          <select
            id="settings-finance-cycle-day"
            value={cycleStartDay}
            onChange={(e) => setFinanceCycleStartDay(Number(e.target.value))}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-sm font-tabular text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            {Array.from({ length: 28 }, (_, idx) => idx + 1).map((day) => (
              <option key={day} value={day}>
                Dia {String(day).padStart(2, '0')}
                {day === 1 ? ' (padrão — calendário)' : ''}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Active Modules */}
      <Card className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Módulos ativos
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Oculte áreas que você não usa no momento. Seus dados continuam salvos com segurança.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {allModules.map((mod) => {
            const Icon = mod.icon;
            const accent = MODULE_ACCENT_STYLES[mod.accent];
            const enabled = isModuleEnabled(mod.id);
            return (
              <div
                key={mod.id}
                className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={cn(
                      'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5',
                      accent.iconBg,
                      accent.iconText,
                    )}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {mod.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  id={`toggle-module-${mod.id}`}
                  aria-checked={enabled}
                  aria-label={`Ativar módulo ${mod.name}`}
                  onClick={() => toggleModule(mod.id)}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full cursor-pointer transition-colors',
                    enabled
                      ? 'bg-[var(--accent-primary)]'
                      : 'bg-[var(--border-strong)]',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform',
                      enabled ? 'translate-x-5.5' : 'translate-x-1',
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Data & Cloud Sync */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Download className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Importação e backup</span>
            </div>
            <Badge tone="emerald">Disponível</Badge>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Importe seus arquivos de saúde e finanças com pré-visualização editável ou faça backup completo em JSON.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              to="/dados?tab=health"
              id="settings-import-health"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Importar Saúde</span>
            </Link>
            <Link
              to="/dados?tab=finance"
              id="settings-import-finance"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Importar Financeiro</span>
            </Link>
            <Link
              to="/dados?tab=backup"
              id="settings-backup-json"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Backup JSON</span>
            </Link>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              {user && sync.state !== 'error' ? (
                <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <CloudOff className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
              )}
              <span>Sincronização na nuvem</span>
            </div>
            <Badge
              tone={
                user
                  ? sync.state === 'error'
                    ? 'rose'
                    : sync.state === 'offline'
                      ? 'amber'
                      : 'emerald'
                  : 'neutral'
              }
            >
              {user
                ? sync.state === 'syncing'
                  ? 'Sincronizando'
                  : sync.state === 'offline'
                    ? 'Offline'
                    : sync.state === 'error'
                      ? 'Erro'
                      : 'Ativa'
                : 'Modo local'}
            </Badge>
          </div>

          {user ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] p-3 space-y-1 text-xs">
                <p className="font-semibold text-[var(--text-primary)]">
                  {user.displayName || 'Conta conectada'}
                </p>
                {user.email ? (
                  <p className="text-[var(--text-secondary)]">{user.email}</p>
                ) : null}
                <p className="text-[var(--text-muted)]">
                  {sync.lastSyncedAt
                    ? `Última sincronização: ${new Date(sync.lastSyncedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Aguardando primeira sincronização'}
                  {sync.pendingCount > 0
                    ? ` · ${sync.pendingCount} pendentes`
                    : ''}
                </p>
              </div>

              {sync.errorMessage ? (
                <p role="alert" className="text-xs text-[var(--danger-primary)]">
                  {sync.errorMessage}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  id="settings-sync-now-btn"
                  disabled={sync.state === 'syncing'}
                  onClick={syncNow}
                >
                  <RefreshCw
                    className={cn(
                      'w-3.5 h-3.5',
                      sync.state === 'syncing' && 'animate-spin',
                    )}
                    aria-hidden="true"
                  />
                  <span>Sincronizar agora</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  id="settings-signout-btn"
                  onClick={signOut}
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sair (manter dados locais)</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Opcional: entre com sua conta Google para manter backup automático e sincronizar seus registros entre web e celular.
              </p>

              {authError ? (
                <p role="alert" className="text-xs text-[var(--danger-primary)]">
                  {authError}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  id="settings-google-signin-btn"
                  disabled={!configured || signingIn}
                  onClick={signInWithGoogle}
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{signingIn ? 'Conectando...' : 'Entrar com Google'}</span>
                </Button>

                {standaloneAuthUrl ? (
                  <a
                    href={standaloneAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Abrir no navegador para entrar</span>
                  </a>
                ) : null}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
