import { useMemo } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import {
  Cloud,
  CloudOff,
  Download,
  HardDrive,
  Home,
  LayoutGrid,
  Moon,
  RefreshCw,
  Settings,
  Smartphone,
  Sun,
} from 'lucide-react';
import { moduleRegistry } from '@/core/modules/registry';
import { usePreferences } from '@/core/preferences/PreferencesContext';
import { useSync } from '@/core/sync/SyncContext';
import { cn, MODULE_ACCENT_STYLES } from '@/components/ui/primitives';

export const APK_DOWNLOAD_URL = '/downloads/controle.apk';

function isRunningNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function AppShell() {
  const { preferences, resolvedTheme, setTheme } = usePreferences();
  const { user, sync } = useSync();
  const location = useLocation();
  const isNativeApp = isRunningNativeApp();

  const enabledModules = useMemo(
    () => moduleRegistry.getEnabled(preferences.disabledModules),
    [preferences.disabledModules],
  );

  const activeModule = useMemo(
    () => moduleRegistry.getByPath(location.pathname),
    [location.pathname],
  );

  const mobileTitle =
    location.pathname === '/configuracoes'
      ? 'Configurações'
      : location.pathname === '/dados'
        ? 'Importação e Backup'
        : activeModule?.name ?? 'Controle';

  const toggleLightDark = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const syncLabel = !user
    ? 'Dados salvos no dispositivo'
    : sync.state === 'syncing'
      ? 'Sincronizando...'
      : sync.state === 'offline'
        ? 'Offline (na fila)'
        : sync.state === 'error'
          ? 'Erro ao sincronizar'
          : 'Sincronizado na nuvem';

  const SyncIcon = !user
    ? HardDrive
    : sync.state === 'syncing'
      ? RefreshCw
      : sync.state === 'offline' || sync.state === 'error'
        ? CloudOff
        : Cloud;

  const syncIconClass = cn(
    user && sync.state === 'synced' && 'text-emerald-600 dark:text-emerald-400',
    sync.state === 'syncing' && 'animate-spin text-[var(--accent-primary)]',
    sync.state === 'error' && 'text-[var(--danger-primary)]',
  );

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Skip to content link for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[var(--accent-primary)] focus:text-[var(--accent-primary-fg)] focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>

      {/* Desktop Sidebar */}
      <aside
        aria-label="Navegação principal"
        className="hidden md:flex md:flex-col md:w-64 lg:w-68 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-card)] sticky top-0 h-dvh"
      >
        <div className="px-5 pt-6 pb-5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] flex items-center justify-center shadow-xs shrink-0">
            <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-base font-semibold tracking-tight leading-none">
                Controle
              </p>
              {!isNativeApp ? (
                <a
                  href={APK_DOWNLOAD_URL}
                  download="Controle.apk"
                  id="download-apk-desktop"
                  title="Baixar app Android (.apk)"
                  aria-label="Baixar aplicativo Android (APK)"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
                >
                  <Smartphone className="w-3 h-3" aria-hidden="true" />
                  <span>APK</span>
                </a>
              ) : null}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Gestão pessoal
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          <NavLink
            to="/"
            end
            id="nav-desktop-home"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
              )
            }
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Início</span>
          </NavLink>

          {enabledModules.length > 0 ? (
            <div className="pt-4 pb-1 px-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Áreas
              </span>
            </div>
          ) : null}

          {enabledModules.map((mod) => {
            const Icon = mod.icon;
            const accent = MODULE_ACCENT_STYLES[mod.accent];
            return (
              <NavLink
                key={mod.id}
                to={mod.basePath}
                id={`nav-desktop-${mod.id}`}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                    isActive
                      ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        isActive ? accent.iconText : 'text-[var(--text-muted)]',
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{mod.name}</span>
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="pt-4 pb-1 px-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Ferramentas
            </span>
          </div>

          <NavLink
            to="/dados"
            id="nav-desktop-data"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                isActive
                  ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
              )
            }
          >
            <Download className="w-4 h-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span>Importar e Backup</span>
          </NavLink>
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] space-y-1">
          <Link
            to="/configuracoes"
            id="sync-status-desktop"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <SyncIcon
              className={cn('w-3.5 h-3.5 shrink-0', syncIconClass)}
              aria-hidden="true"
            />
            <span className="truncate">{syncLabel}</span>
          </Link>

          <div className="flex items-center gap-1">
            <NavLink
              to="/configuracoes"
              id="nav-desktop-settings"
              className={({ isActive }) =>
                cn(
                  'flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
                )
              }
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Configurações</span>
            </NavLink>

            <button
              type="button"
              id="theme-toggle-desktop"
              onClick={toggleLightDark}
              aria-label={
                resolvedTheme === 'dark'
                  ? 'Mudar para tema claro'
                  : 'Mudar para tema escuro'
              }
              title={resolvedTheme === 'dark' ? 'Tema claro' : 'Tema escuro'}
              className="p-2.5 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 safe-top bg-[var(--surface-card)]/92 backdrop-blur-md border-b border-[var(--border-subtle)]">
          <div className="h-14 px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] flex items-center justify-center shrink-0">
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold text-base tracking-tight truncate">
                  {mobileTitle}
                </span>
                {!isNativeApp && mobileTitle === 'Controle' ? (
                  <a
                    href={APK_DOWNLOAD_URL}
                    download="Controle.apk"
                    id="download-apk-mobile"
                    title="Baixar app Android (.apk)"
                    aria-label="Baixar aplicativo Android (APK)"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--surface-subtle)] shrink-0"
                  >
                    <Smartphone className="w-3 h-3" aria-hidden="true" />
                    <span>APK</span>
                  </a>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Link
                to="/configuracoes"
                id="sync-status-mobile"
                aria-label={syncLabel}
                title={syncLabel}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <SyncIcon
                  className={cn('w-4 h-4', syncIconClass)}
                  aria-hidden="true"
                />
              </Link>
              <button
                type="button"
                id="theme-toggle-mobile"
                onClick={toggleLightDark}
                aria-label={
                  resolvedTheme === 'dark'
                    ? 'Mudar para tema claro'
                    : 'Mudar para tema escuro'
                }
                className="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Moon className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
              <NavLink
                to="/configuracoes"
                id="nav-mobile-settings"
                aria-label="Configurações"
                className={({ isActive }) =>
                  cn(
                    'p-2 rounded-xl',
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]',
                  )
                }
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
              </NavLink>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-5xl min-w-0 mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 pb-22 md:pb-10 outline-none overflow-x-clip"
        >
          <div key={location.pathname} className="animate-page-in min-w-0 w-full">
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Navegação móvel"
          className="md:hidden fixed bottom-0 left-0 right-0 w-full max-w-[100vw] overflow-hidden z-30 safe-bottom bg-[var(--surface-card)]/95 backdrop-blur-md border-t border-[var(--border-subtle)]"
        >
          <div className="flex items-stretch justify-around gap-0.5 h-16 px-1.5 w-full max-w-full overflow-hidden">
            <NavLink
              to="/"
              end
              id="nav-mobile-home"
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] sm:text-[11px] font-medium rounded-xl my-1.5 min-w-0 leading-tight',
                  isActive
                    ? 'text-[var(--accent-primary)] bg-[var(--accent-soft)]/70'
                    : 'text-[var(--text-muted)]',
                )
              }
            >
              <Home className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full px-0.5">Início</span>
            </NavLink>

            {enabledModules.map((mod) => {
              const Icon = mod.icon;
              const accent = MODULE_ACCENT_STYLES[mod.accent];
              return (
                <NavLink
                  key={mod.id}
                  to={mod.basePath}
                  id={`nav-mobile-${mod.id}`}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] sm:text-[11px] font-medium rounded-xl my-1.5 min-w-0 leading-tight',
                      isActive
                        ? `${accent.activeNav} bg-[var(--surface-subtle)]`
                        : 'text-[var(--text-muted)]',
                    )
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-full px-0.5">
                    {mod.shortName}
                  </span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
