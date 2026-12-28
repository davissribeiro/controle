import { useMemo } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { moduleRegistry } from '@/core/modules/registry';
import {
  PreferencesProvider,
  usePreferences,
} from '@/core/preferences/PreferencesContext';
import { AppShell } from '@/components/layout/AppShell';
import { HomePage } from '@/pages/HomePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { DataCenterPage } from '@/pages/DataCenterPage';

export function AppRoutes() {
  const { preferences } = usePreferences();

  const enabledModules = useMemo(
    () => moduleRegistry.getEnabled(preferences.disabledModules),
    [preferences.disabledModules],
  );

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />
        {enabledModules.map((mod) => {
          const ModuleComponent = mod.component;
          return (
            <Route
              key={mod.id}
              path={`${mod.basePath}/*`}
              element={<ModuleComponent />}
            />
          );
        })}
        <Route path="/dados" element={<DataCenterPage />} />
        <Route path="/configuracoes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <PreferencesProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </PreferencesProvider>
  );
}

export default App;
