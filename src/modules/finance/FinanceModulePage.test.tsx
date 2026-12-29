import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import { FinanceModulePage } from './FinanceModulePage';

afterEach(async () => {
  await deleteControleDB();
});

describe('FinanceModulePage', () => {
  it('adds expense with custom category, tracks bill monthly reset, and projects recurring item', async () => {
    const user = userEvent.setup();
    render(<FinanceModulePage />);

    // Clean state on Expenses
    await waitFor(() => {
      expect(screen.getByText(/nenhum gasto neste mês/i)).toBeInTheDocument();
    });

    // Add expense with custom category via dropdown ("Outros") + optional note
    await user.click(document.getElementById('expense-new-btn')!);
    await user.type(document.getElementById('expense-amount')!, '42,50');
    await user.selectOptions(
      document.getElementById('expense-category-select')!,
      '__other__',
    );
    await user.type(document.getElementById('expense-category')!, 'Pet');
    await user.type(document.getElementById('expense-note')!, 'Ração do mês');
    await user.click(document.getElementById('expense-save-btn')!);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('Pet').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Ração do mês')).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s*42,50/).length).toBeGreaterThanOrEqual(1);

    // Switch to Recurring sub-tab inside Gastos and add a monthly subscription
    await user.click(document.getElementById('expenses-subtab-recurring')!);
    await user.click(document.getElementById('recurring-new-btn')!);
    await user.type(document.getElementById('rec-name')!, 'Academia');
    await user.type(document.getElementById('rec-amount')!, '99,90');
    await user.type(document.getElementById('rec-day')!, '28');
    await user.click(document.getElementById('rec-save-btn')!);

    await waitFor(() => {
      expect(screen.getByText('Academia')).toBeInTheDocument();
    });
    expect(screen.queryByText('Vence neste mês')).not.toBeInTheDocument();

    // Switch to Bills, add fixed bill, verify recurring is shown, mark paid, then advance month -> reset!
    await user.click(document.getElementById('finance-tab-bills')!);
    expect(screen.getByText('Academia')).toBeInTheDocument();

    await user.click(document.getElementById('bill-new-btn')!);
    await user.type(document.getElementById('bill-name')!, 'Telefone');
    await user.type(document.getElementById('bill-due-day')!, '10');
    await user.click(document.getElementById('bill-save-btn')!);

    await waitFor(() => {
      expect(screen.getByText('Telefone')).toBeInTheDocument();
    });
    expect(screen.getByText('0 de 1 pagas')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /marcar telefone como paga/i }),
    );
    await waitFor(() => {
      expect(screen.getByText('1 de 1 pagas')).toBeInTheDocument();
    });

    // Advance to next month -> automatically resets to unpaid!
    await user.click(document.getElementById('finance-next-month')!);
    await waitFor(() => {
      expect(screen.getByText('0 de 1 pagas')).toBeInTheDocument();
    });

    // Go back to original month -> history preserved!
    await user.click(document.getElementById('finance-prev-month')!);
    await waitFor(() => {
      expect(screen.getByText('1 de 1 pagas')).toBeInTheDocument();
    });
  });
});
