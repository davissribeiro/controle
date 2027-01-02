import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteControleDB } from '@/core/storage/db';
import { FinanceModulePage } from './FinanceModulePage';

afterEach(async () => {
  await deleteControleDB();
});

describe('Finance Etapa 5 — Settlements & Protected Investments', () => {
  it('rolls over installment items automatically to next month, formats share text, and syncs with Bills', async () => {
    const user = userEvent.setup();
    render(<FinanceModulePage />);

    await waitFor(() => {
      expect(document.getElementById('finance-tab-settlements')).toBeInTheDocument();
    });

    await user.click(document.getElementById('finance-tab-settlements')!);
    await waitFor(() => {
      expect(
        document.getElementById('settlement-add-person-btn'),
      ).toBeInTheDocument();
    });
    await user.click(document.getElementById('settlement-add-person-btn')!);
    await user.type(document.getElementById('person-name')!, 'Irmã');
    await user.click(document.getElementById('person-save-btn')!);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Irmã' })).toBeInTheDocument();
    });

    // Add an installment debit x3
    await user.click(screen.getByRole('button', { name: /^adicionar$/i }));
    await user.type(document.getElementById('settlement-amount')!, '-45,00');
    await user.type(document.getElementById('settlement-installments')!, '3');
    await user.type(
      document.getElementById('settlement-description')!,
      'Presente compartilhado',
    );
    await user.click(document.getElementById('settlement-item-save-btn')!);

    await waitFor(() => {
      expect(screen.getByText('Presente compartilhado')).toBeInTheDocument();
    });
    expect(screen.getByText('x3')).toBeInTheDocument();

    // Open share modal and verify formatted text
    await user.click(screen.getByRole('button', { name: /^enviar$/i }));
    expect(document.getElementById('settlement-share-preview')?.textContent).toContain(
      'Presente compartilhado x3',
    );
    await user.click(screen.getByRole('button', { name: /fechar formulário/i }));

    // Advance to next month -> Bills tab shows previous month's settlement (-R$ 45,00)
    await user.click(document.getElementById('finance-next-month')!);
    await user.click(document.getElementById('finance-tab-bills')!);
    await waitFor(() => {
      expect(screen.getByText(/acerto — irmã/i)).toBeInTheDocument();
      expect(screen.getByText(/-R\$\s*45,00/)).toBeInTheDocument();
    });

    // Check Acertos in this next month -> x3 automatically rolled over as x2!
    await user.click(document.getElementById('finance-tab-settlements')!);
    await waitFor(() => {
      expect(screen.getByText('x2')).toBeInTheDocument();
    });
  });

  it('toggles audited status on expense month without blocking edits or next month', async () => {
    const user = userEvent.setup();
    render(<FinanceModulePage />);

    await waitFor(() => {
      expect(document.getElementById('expense-month-audited-checkbox')).toBeInTheDocument();
    });

    const checkbox = document.getElementById(
      'expense-month-audited-checkbox',
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(screen.getByText(/em andamento/i)).toBeInTheDocument();

    await user.click(checkbox);
    await waitFor(() => {
      expect(
        (document.getElementById('expense-month-audited-checkbox') as HTMLInputElement)
          .checked,
      ).toBe(true);
      expect(screen.getByText(/^auditado$/i)).toBeInTheDocument();
    });

    // Next month remains independent and editable
    await user.click(document.getElementById('finance-next-month')!);
    await waitFor(() => {
      expect(
        (document.getElementById('expense-month-audited-checkbox') as HTMLInputElement)
          .checked,
      ).toBe(false);
    });
  });

  it('requires creating PIN on first Investments entry, locks upon tab switch, and verifies PIN on re-entry', async () => {
    const user = userEvent.setup();
    render(<FinanceModulePage />);

    await waitFor(() => {
      expect(document.getElementById('finance-tab-investments')).toBeInTheDocument();
    });

    // First entry -> setup flow
    await user.click(document.getElementById('finance-tab-investments')!);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /proteger aba de investimentos/i }),
      ).toBeInTheDocument();
    });

    // Create & confirm PIN 1234
    await user.type(document.getElementById('lock-pin-input')!, '1234');
    await user.click(document.getElementById('lock-setup-submit')!);
    await user.type(document.getElementById('lock-pin-input')!, '1234');
    await user.click(document.getElementById('lock-setup-submit')!);

    // Unlocked -> add asset
    await waitFor(() => {
      expect(document.getElementById('investments-add-btn')).toBeInTheDocument();
    });
    await user.click(document.getElementById('investments-add-btn')!);
    await user.type(document.getElementById('inv-asset')!, 'Ativo Exemplo');
    await user.type(document.getElementById('inv-amount')!, '2500,00');
    await user.type(document.getElementById('inv-date')!, '15/12');
    await user.click(document.getElementById('inv-save-btn')!);

    await waitFor(() => {
      expect(screen.getByText('Ativo Exemplo')).toBeInTheDocument();
    });

    // Leave tab and come back -> must be locked!
    await user.click(document.getElementById('finance-tab-expenses')!);
    await user.click(document.getElementById('finance-tab-investments')!);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /investimentos bloqueados/i }),
      ).toBeInTheDocument();
    });

    // Wrong PIN -> rejected
    await user.type(document.getElementById('lock-unlock-pin')!, '9999');
    await user.click(document.getElementById('lock-unlock-submit')!);
    await waitFor(() => {
      expect(screen.getByText(/pin incorreto/i)).toBeInTheDocument();
    });

    // Correct PIN -> unlocked and asset visible
    await user.type(document.getElementById('lock-unlock-pin')!, '1234');
    await user.click(document.getElementById('lock-unlock-submit')!);
    await waitFor(() => {
      expect(screen.getByText('Ativo Exemplo')).toBeInTheDocument();
    });
  });
});
