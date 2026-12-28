import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import { financeRepository } from './repository';
import { investmentsRepository } from './settlementsRepository';
import { saveInvestmentsLock } from './lock';
import { getCurrentMonthKey, shiftMonthKey } from './utils';
import { FinanceModulePage } from './FinanceModulePage';

afterEach(async () => {
  await deleteControleDB();
});

describe('FinanceStatsTab integration', () => {
  it('renders evolution chart, averages, comparison, export preview, and hides patrimony until unlocked', async () => {
    const curMonth = getCurrentMonthKey();
    const prevMonth = shiftMonthKey(curMonth, -1);

    await financeRepository.saveExpense({
      month: prevMonth,
      amount: 100,
      category: 'Almoço',
    });
    await financeRepository.saveExpense({
      month: curMonth,
      amount: 180,
      category: 'Almoço',
    });
    await financeRepository.saveExpense({
      month: curMonth,
      amount: 120,
      category: 'Lazer',
      note: 'cinema e jantar',
    });

    await saveInvestmentsLock('pin', '4321');
    await investmentsRepository.upsertEntry(curMonth, {
      group: 'Reserva',
      asset: 'Selic',
      amount: 9999,
    });

    const user = userEvent.setup();
    render(<FinanceModulePage />);

    await waitFor(() => {
      expect(document.getElementById('finance-tab-stats')).toBeInTheDocument();
    });
    await user.click(document.getElementById('finance-tab-stats')!);

    await waitFor(() => {
      expect(
        screen.getByRole('img', { name: /gráfico de evolução mensal de gastos/i }),
      ).toBeInTheDocument();
    });

    // Sensitive patrimony value must NOT be visible before unlocking
    expect(screen.queryByText(/9\.999,00/)).not.toBeInTheDocument();

    // Open export modal and verify patrimony is excluded while locked
    await user.click(document.getElementById('finance-export-summary-btn')!);
    const previewLocked =
      document.getElementById('finance-export-preview')?.textContent ?? '';
    expect(previewLocked).toContain('Almoço');
    expect(previewLocked).toContain('cinema e jantar');
    expect(previewLocked).not.toContain('9.999');
    await user.click(screen.getByRole('button', { name: /fechar exportação/i }));

    // Unlock patrimony with PIN
    await user.click(document.getElementById('stats-unlock-patrimony-btn')!);
    await user.type(document.getElementById('lock-unlock-pin')!, '4321');
    await user.click(document.getElementById('lock-unlock-submit')!);

    await waitFor(() => {
      expect(
        screen.getByRole('img', { name: /gráfico de evolução do patrimônio/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText(/9\.999,00/).length).toBeGreaterThanOrEqual(1);
  });
});
