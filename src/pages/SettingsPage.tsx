import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Cloud,
  Download,
  Monitor,
  Moon,
  Sun,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { moduleRegistry } from '@/core/modules/registry';
import { usePreferences } from '@/core/preferences/PreferencesContext';
import type { ThemeMode } from '@/core/types/entities';
import {
  Badge,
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
  const { preferences, setTheme, toggleModule, isModuleEnabled } =
    usePreferences();

  const allModules = useMemo(() => moduleRegistry.getAll(), []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações"
        description="Ajuste a aparência e escolha quais áreas ficam ativas na sua navegação."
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

      {/* Data & Sync */}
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

        <Card className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Cloud className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Sincronização na nuvem</span>
            </div>
            <Badge>Modo local</Badge>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Seus registros ficam salvos no dispositivo. A sincronização opcional entre web e celular será ativada na etapa de nuvem.
          </p>
        </Card>
      </div>
    </div>
  );
}
