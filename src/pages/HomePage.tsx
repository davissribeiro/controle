import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Settings2, Sparkles } from 'lucide-react';
import { moduleRegistry } from '@/core/modules/registry';
import { usePreferences } from '@/core/preferences/PreferencesContext';
import { openControleDB } from '@/core/storage/db';
import { subscribeStorageChanges } from '@/core/storage/events';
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

export function HomePage() {
  const { preferences } = usePreferences();
  const [countsByModule, setCountsByModule] = useState<Record<string, number>>({});

  const enabledModules = useMemo(
    () => moduleRegistry.getEnabled(preferences.disabledModules),
    [preferences.disabledModules],
  );

  useEffect(() => {
    let active = true;
    async function loadCounts() {
      const db = await openControleDB();
      const next: Record<string, number> = {};
      for (const mod of enabledModules) {
        let total = 0;
        for (const store of mod.stores) {
          const rows = await db.getAll(store);
          total += rows.filter((item) => !item.deletedAt).length;
        }
        next[mod.id] = total;
      }
      if (active) setCountsByModule(next);
    }
    loadCounts().catch(() => {
      // Ignore count failures gracefully
    });
    const unsub = subscribeStorageChanges((ev) => {
      if (ev.source === 'remote') {
        loadCounts().catch(() => {});
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [enabledModules]);

  const todayLabel = useMemo(() => {
    const raw = formatTodayPtBr();
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Seu painel pessoal"
        description={`${todayLabel} · Escolha uma área abaixo para começar seus registros.`}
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
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {enabledModules.map((mod) => {
            const Icon = mod.icon;
            const accent = MODULE_ACCENT_STYLES[mod.accent];
            const count = countsByModule[mod.id] ?? 0;
            return (
              <Link
                key={mod.id}
                to={mod.basePath}
                id={`home-module-card-${mod.id}`}
                className="group block focus:outline-none rounded-2xl"
              >
                <Card
                  interactive
                  className="h-full flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div
                        className={cn(
                          'w-11 h-11 rounded-xl flex items-center justify-center',
                          accent.iconBg,
                          accent.iconText,
                        )}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <ArrowRight
                        className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">
                        {mod.name}
                      </h2>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>Abrir área</span>
                    <span className="font-tabular">
                      {count} {count === 1 ? 'registro' : 'registros'}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </section>
      )}

      <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Espaço limpo e modular
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              O aplicativo inicia sem dados pessoais. Você pode escolher quais áreas
              manter visíveis em Configurações e importar seus arquivos de histórico
              quando quiser.
            </p>
          </div>
        </div>
        <Link
          to="/configuracoes"
          className="inline-flex items-center justify-center h-9 px-3.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] shrink-0"
        >
          Personalizar áreas
        </Link>
      </Card>
    </div>
  );
}
