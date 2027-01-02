import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Cloud,
  Settings2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { moduleRegistry } from '@/core/modules/registry';
import { usePreferences } from '@/core/preferences/PreferencesContext';
import { useSync } from '@/core/sync/SyncContext';
import { openControleDB } from '@/core/storage/db';
import { subscribeStorageChanges } from '@/core/storage/events';
import { formatWeightKg } from '@/modules/health/utils';
import {
  formatCurrencyBrl,
  getCurrentMonthKey,
} from '@/modules/finance/utils';
import {
  Card,
  EmptyState,
  MODULE_ACCENT_STYLES,
  PageHeader,
  cn,
} from '@/components/ui/primitives';

function formatTodayPtBr(): string {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
}

interface ModuleHighlights {
  counts: Record<string, number>;
  hints: Record<string, string>;
}

export function HomePage() {
  const { preferences } = usePreferences();
  const { user } = useSync();
  const [highlights, setHighlights] = useState<ModuleHighlights>({
    counts: {},
    hints: {},
  });

  const enabledModules = useMemo(
    () => moduleRegistry.getEnabled(preferences.disabledModules),
    [preferences.disabledModules],
  );

  useEffect(() => {
    let active = true;
    async function loadOverview() {
      const db = await openControleDB();
      const counts: Record<string, number> = {};
      const hints: Record<string, string> = {};

      for (const mod of enabledModules) {
        let total = 0;
        for (const store of mod.stores) {
          const rows = await db.getAll(store);
          if (store === 'notes') {
            total += rows.filter(
              (item) => !item.deletedAt && !('isPrivate' in item && item.isPrivate),
            ).length;
          } else {
            total += rows.filter((item) => !item.deletedAt).length;
          }
        }
        counts[mod.id] = total;
      }

      // Live privacy-safe module highlights (never exposes locked Investments or Private Notes)
      const publicNotes = (await db.getAll('notes'))
        .filter((n) => !n.deletedAt && !n.isPrivate)
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt.localeCompare(a.updatedAt);
        });
      if (publicNotes.length > 0) {
        const pinnedCount = publicNotes.filter((n) => n.pinned).length;
        hints.notes =
          pinnedCount > 0
            ? `${pinnedCount} ${pinnedCount === 1 ? 'fixada' : 'fixadas'} · ${publicNotes.length} ${publicNotes.length === 1 ? 'nota' : 'notas'}`
            : `${publicNotes.length} ${publicNotes.length === 1 ? 'nota salva' : 'notas salvas'}`;
      }

      const healthRows = (await db.getAll('health_entries'))
        .filter((e) => !e.deletedAt)
        .sort((a, b) => b.date.localeCompare(a.date));
      const latestWithWeight = healthRows.find((e) => e.weightKg != null);
      if (latestWithWeight?.weightKg != null) {
        hints.health = `Último peso: ${formatWeightKg(latestWithWeight.weightKg)}`;
      } else if (healthRows.length > 0) {
        hints.health = `${healthRows.length} ${healthRows.length === 1 ? 'dia anotado' : 'dias anotados'}`;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const upcomingAppts = (await db.getAll('appointments'))
        .filter((a) => !a.deletedAt && !a.completed && a.date >= todayIso)
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      if (upcomingAppts.length > 0) {
        const next = upcomingAppts[0];
        const dm = next.date.split('-').slice(1).reverse().join('/');
        hints.appointments = `Próximo: ${dm} às ${next.time} · ${next.title}`;
      }

      const curMonth = getCurrentMonthKey(
        new Date(),
        preferences.financeCycleStartDay,
      );
      const monthExpenses = (await db.getAll('finance_expenses')).filter(
        (e) => !e.deletedAt && e.month === curMonth,
      );
      if (monthExpenses.length > 0) {
        const sum =
          Math.round(monthExpenses.reduce((acc, e) => acc + e.amount, 0) * 100) /
          100;
        hints.finance = `Gastos do mês: ${formatCurrencyBrl(sum)}`;
      }

      if (active) setHighlights({ counts, hints });
    }

    loadOverview().catch(() => {
      // Ignore count failures gracefully
    });
    const unsub = subscribeStorageChanges((ev) => {
      if (ev.source === 'remote') {
        loadOverview().catch(() => {});
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [enabledModules, preferences.financeCycleStartDay]);

  const todayLabel = useMemo(() => {
    const raw = formatTodayPtBr();
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  const totalRecords = useMemo(
    () =>
      Object.values(highlights.counts).reduce((sum, value) => sum + value, 0),
    [highlights.counts],
  );

  return (
    <div className="space-y-4 sm:space-y-7 min-w-0">
      <PageHeader
        title="Seu painel pessoal"
        description={`${todayLabel} · Escolha uma área abaixo para acompanhar ou registrar seus dados.`}
      />

      {enabledModules.length === 0 ? (
        <EmptyState
          icon={Settings2}
          title="Nenhuma área ativa no momento"
          description="Ative pelo menos um módulo nas configurações para exibir suas áreas de controle aqui."
          action={
            <Link
              to="/configuracoes"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-medium bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)]"
            >
              Abrir configurações
            </Link>
          }
        />
      ) : (
        <section
          aria-label="Áreas ativas"
          className="grid gap-3 sm:gap-4 sm:grid-cols-2 min-w-0"
        >
          {enabledModules.map((mod) => {
            const Icon = mod.icon;
            const accent = MODULE_ACCENT_STYLES[mod.accent];
            const count = highlights.counts[mod.id] ?? 0;
            const hint = highlights.hints[mod.id];

            return (
              <Link
                key={mod.id}
                to={mod.basePath}
                id={`home-module-card-${mod.id}`}
                className="group block min-w-0 focus:outline-none rounded-2xl"
              >
                <Card
                  interactive
                  className="h-full min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3 sm:gap-5"
                >
                  <div className="space-y-2.5 sm:space-y-4 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={cn(
                          'w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0',
                          accent.iconBg,
                          accent.iconText,
                        )}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <ArrowRight
                        className="w-4 h-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">
                        {mod.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 sm:pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] min-w-0">
                    <span className="truncate font-medium text-[var(--text-secondary)] min-w-0">
                      {hint ?? 'Abrir área'}
                    </span>
                    <span className="font-tabular shrink-0">
                      {count} {count === 1 ? 'registro' : 'registros'}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </section>
      )}

      {/* Quick Start / Data Tools Banner */}
      <Card className="min-w-0 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {totalRecords === 0
                ? 'Espaço limpo pronto para começar'
                : 'Seus dados sempre sob seu controle'}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {totalRecords === 0
                ? 'Importe seus históricos de saúde ou finanças em texto, ou ative a sincronização na nuvem quando quiser.'
                : 'Você pode importar novos arquivos, baixar um backup completo em JSON ou personalizar quais áreas exibir.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/dados"
            id="home-quick-import"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] hover:opacity-90"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Importar / Backup</span>
          </Link>
          {!user ? (
            <Link
              to="/configuracoes"
              id="home-quick-sync"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ativar nuvem</span>
            </Link>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
