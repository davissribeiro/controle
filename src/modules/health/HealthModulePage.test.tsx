import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import { HealthModulePage } from './HealthModulePage';

afterEach(async () => {
  await deleteControleDB();
});

describe('HealthModulePage', () => {
  it('creates an entry with weight, sleep, skipped meal, and exercise, then shows charts and stats', async () => {
    const user = userEvent.setup();
    render(<HealthModulePage />);

    // Clean initial state
    await waitFor(() => {
      expect(
        screen.getByText(/nenhum registro de saúde ainda/i),
      ).toBeInTheDocument();
    });

    // Open form
    await user.click(screen.getByRole('button', { name: /criar primeiro registro/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Fill weight, sleep, skipped meal, and exercise
    await user.type(document.getElementById('health-weight')!, '71,35');
    await user.type(document.getElementById('health-sleep-start')!, '01:00');
    await user.type(document.getElementById('health-sleep-end')!, '08:30');
    expect(screen.getByText(/duração:\s*7h30/i)).toBeInTheDocument();

    await user.click(document.getElementById('health-meal-skip-morning')!);
    await user.type(document.getElementById('health-activities')!, 'Natação, Basquete');

    await user.click(document.getElementById('health-save-button')!);

    // Verify rendered in diary
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('71,35 kg').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('7h30').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Natação').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Basquete').length).toBeGreaterThanOrEqual(1);

    // Switch to Charts tab and toggle sleep chart
    await user.click(document.getElementById('health-tab-charts')!);
    expect(
      screen.getByRole('img', { name: /gráfico de evolução de peso/i }),
    ).toBeInTheDocument();
    await user.click(document.getElementById('health-chart-toggle-sleep')!);
    expect(
      screen.getByRole('img', { name: /gráfico de evolução de sono/i }),
    ).toBeInTheDocument();

    // Switch to Stats tab
    await user.click(document.getElementById('health-tab-stats')!);
    expect(screen.getByText(/refeições puladas por período/i)).toBeInTheDocument();
    expect(screen.getByText('Natação')).toBeInTheDocument();
  });
});
