import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import { AppointmentsModulePage } from './AppointmentsModulePage';

afterEach(async () => {
  await deleteControleDB();
});

describe('AppointmentsModulePage', () => {
  it('creates an appointment with multiple reminders, displays it on calendar and list, and toggles completion', async () => {
    const user = userEvent.setup();
    render(<AppointmentsModulePage />);

    await waitFor(() => {
      expect(screen.getByText(/nenhum compromisso marcado/i)).toBeInTheDocument();
    });

    await user.click(document.getElementById('appt-new-btn')!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(
      document.getElementById('appt-title')!,
      'Retorno na nutricionista',
    );
    fireEvent.change(document.getElementById('appt-date')!, {
      target: { value: '2027-01-05' },
    });
    fireEvent.change(document.getElementById('appt-time')!, {
      target: { value: '08:00' },
    });
    await user.type(
      document.getElementById('appt-notes')!,
      'Levar resultado dos exames',
    );

    // Select multiple reminder options (preset + custom)
    await user.click(document.getElementById('appt-preset-hour_2')!);
    await user.click(document.getElementById('appt-preset-day_before_20')!);
    fireEvent.change(document.getElementById('appt-custom-time')!, {
      target: { value: '18:30' },
    });
    await user.click(document.getElementById('appt-add-custom-reminder')!);

    // Live trigger previews should appear
    expect(screen.getAllByText(/avisará em/i)).toHaveLength(3);

    await user.click(document.getElementById('appt-save-button')!);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Visible in selected calendar day panel
    expect(screen.getByText('Retorno na nutricionista')).toBeInTheDocument();
    expect(screen.getByText('Levar resultado dos exames')).toBeInTheDocument();
    expect(screen.getByText('2 horas antes')).toBeInTheDocument();
    expect(screen.getByText('Dia anterior às 20:00')).toBeInTheDocument();
    expect(screen.getByText('Dia anterior às 18:30')).toBeInTheDocument();

    // Toggle completed
    await user.click(
      screen.getByRole('button', { name: /concluir retorno na nutricionista/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /reabrir retorno na nutricionista/i }),
      ).toBeInTheDocument();
    });

    // Switch to upcoming list and check Completed filter
    await user.click(document.getElementById('appt-tab-list')!);
    await user.click(screen.getByRole('button', { name: 'Concluídos' }));
    expect(screen.getByText('Retorno na nutricionista')).toBeInTheDocument();
  });
});
