import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { PreferencesProvider } from '@/core/preferences/PreferencesContext';
import { moduleRegistry } from '@/core/modules/registry';
import { registerBuiltinModules } from '@/modules';
import { deleteControleDB } from '@/core/storage/db';

async function renderApp(initialEntries: string[] = ['/']) {
  const result = render(
    <PreferencesProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </PreferencesProvider>,
  );
  await waitFor(() => {
    expect(document.documentElement.dataset.theme).toMatch(/light|dark/);
  });
  return result;
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
  delete document.documentElement.dataset.theme;
  moduleRegistry.clear();
  registerBuiltinModules();
});

afterEach(async () => {
  await deleteControleDB();
});

describe('App Shell & Navigation', () => {
  it('renders the clean home hub with all four registered modules with Notas first before Saúde', async () => {
    await renderApp(['/']);

    expect(moduleRegistry.getAll().map((m) => m.id)).toEqual([
      'notes',
      'health',
      'appointments',
      'finance',
    ]);

    expect(
      screen.getByRole('heading', { name: /seu painel pessoal/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Notas' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Saúde' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Compromissos' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Financeiro' }),
    ).toBeInTheDocument();

    // Ensure Notas card appears before Saúde card in DOM order
    const notesCard = document.getElementById('home-module-card-notes')!;
    const healthCard = document.getElementById('home-module-card-health')!;
    expect(
      Boolean(
        notesCard.compareDocumentPosition(healthCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const apkLink = document.getElementById('download-apk-desktop');
    expect(apkLink).toHaveAttribute('href', '/downloads/controle.apk');
  });

  it('navigates into a module shell and switches themes in settings', async () => {
    const user = userEvent.setup();
    await renderApp(['/']);

    await user.click(document.getElementById('home-module-card-health')!);
    expect(
      screen.getByRole('heading', { name: 'Saúde' }),
    ).toBeInTheDocument();

    await user.click(document.getElementById('nav-desktop-settings')!);
    expect(
      screen.getByRole('heading', { name: 'Configurações' }),
    ).toBeInTheDocument();

    await user.click(document.getElementById('theme-option-dark')!);
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });

  it('toggles module visibility dynamically from settings', async () => {
    const user = userEvent.setup();
    await renderApp(['/configuracoes']);

    const financeSwitch = screen.getByRole('switch', {
      name: /ativar módulo financeiro/i,
    });
    expect(financeSwitch).toHaveAttribute('aria-checked', 'true');
    expect(document.getElementById('nav-desktop-finance')).toBeInTheDocument();

    await user.click(financeSwitch);
    expect(financeSwitch).toHaveAttribute('aria-checked', 'false');
    expect(document.getElementById('nav-desktop-finance')).not.toBeInTheDocument();
  });
});
