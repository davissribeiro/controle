import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getMeta, setMeta } from '@/core/storage/db';
import type { AppPreferences, ThemeMode } from '@/core/types/entities';
import { sanitizeCycleStartDay } from '@/modules/finance/utils';

const THEME_STORAGE_KEY = 'controle.theme';
const FINANCE_CYCLE_DAY_STORAGE_KEY = 'controle.financeCycleStartDay';
export const PREFERENCES_UPDATED_EVENT = 'controle:preferences-updated';

const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'system',
  disabledModules: [],
  financeCycleStartDay: 1,
};

interface PreferencesContextValue {
  preferences: AppPreferences;
  resolvedTheme: 'light' | 'dark';
  loaded: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleModule: (moduleId: string) => void;
  isModuleEnabled: (moduleId: string) => boolean;
  setFinanceCycleStartDay: (day: number) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
  return 'system';
}

function readInitialCycleDay(): number {
  try {
    const stored = window.localStorage.getItem(FINANCE_CYCLE_DAY_STORAGE_KEY);
    if (stored != null && stored.trim() !== '') {
      return sanitizeCycleStartDay(Number(stored));
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
  return 1;
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AppPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    theme: readInitialTheme(),
    financeCycleStartDay: readInitialCycleDay(),
  }));
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(
    getSystemTheme,
  );
  const [loaded, setLoaded] = useState(false);

  const loadSavedPreferences = useCallback(async () => {
    const saved = await getMeta<AppPreferences>('preferences');
    if (saved) {
      const cycleDay = sanitizeCycleStartDay(saved.financeCycleStartDay);
      try {
        window.localStorage.setItem(
          FINANCE_CYCLE_DAY_STORAGE_KEY,
          String(cycleDay),
        );
      } catch {
        // Ignore storage errors
      }
      setPreferences({
        theme: saved.theme ?? 'system',
        disabledModules: Array.isArray(saved.disabledModules)
          ? saved.disabledModules
          : [],
        financeCycleStartDay: cycleDay,
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadSavedPreferences()
      .then(() => {
        if (active) setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });

    const handleExternalUpdate = () => {
      void loadSavedPreferences();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(PREFERENCES_UPDATED_EVENT, handleExternalUpdate);
    }
    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener(
          PREFERENCES_UPDATED_EVENT,
          handleExternalUpdate,
        );
      }
    };
  }, [loadSavedPreferences]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    preferences.theme === 'system' ? systemTheme : preferences.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  const persist = useCallback((next: AppPreferences) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next.theme);
      window.localStorage.setItem(
        FINANCE_CYCLE_DAY_STORAGE_KEY,
        String(sanitizeCycleStartDay(next.financeCycleStartDay)),
      );
    } catch {
      // Ignore storage access errors
    }
    void setMeta<AppPreferences>('preferences', next);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      setPreferences((prev) => {
        const next: AppPreferences = { ...prev, theme };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const toggleModule = useCallback(
    (moduleId: string) => {
      setPreferences((prev) => {
        const isDisabled = prev.disabledModules.includes(moduleId);
        const disabledModules = isDisabled
          ? prev.disabledModules.filter((id) => id !== moduleId)
          : [...prev.disabledModules, moduleId];
        const next: AppPreferences = { ...prev, disabledModules };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const setFinanceCycleStartDay = useCallback(
    (day: number) => {
      const safeDay = sanitizeCycleStartDay(day);
      setPreferences((prev) => {
        const next: AppPreferences = {
          ...prev,
          financeCycleStartDay: safeDay,
        };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const isModuleEnabled = useCallback(
    (moduleId: string) => !preferences.disabledModules.includes(moduleId),
    [preferences.disabledModules],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      resolvedTheme,
      loaded,
      setTheme,
      toggleModule,
      isModuleEnabled,
      setFinanceCycleStartDay,
    }),
    [
      preferences,
      resolvedTheme,
      loaded,
      setTheme,
      toggleModule,
      isModuleEnabled,
      setFinanceCycleStartDay,
    ],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences deve ser usado dentro de PreferencesProvider.');
  }
  return ctx;
}

export function usePreferencesOptional(): PreferencesContextValue | null {
  return useContext(PreferencesContext);
}
