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

const THEME_STORAGE_KEY = 'controle.theme';

const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'system',
  disabledModules: [],
};

interface PreferencesContextValue {
  preferences: AppPreferences;
  resolvedTheme: 'light' | 'dark';
  loaded: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleModule: (moduleId: string) => void;
  isModuleEnabled: (moduleId: string) => boolean;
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
  }));
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(
    getSystemTheme,
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    getMeta<AppPreferences>('preferences')
      .then((saved) => {
        if (!active) return;
        if (saved) {
          setPreferences({
            theme: saved.theme ?? 'system',
            disabledModules: Array.isArray(saved.disabledModules)
              ? saved.disabledModules
              : [],
          });
        }
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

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
    }),
    [preferences, resolvedTheme, loaded, setTheme, toggleModule, isModuleEnabled],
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
