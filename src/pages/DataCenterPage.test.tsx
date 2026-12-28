import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { deleteControleDB } from '@/core/storage/db';
import { healthRepository } from '@/modules/health/repository';
import { financeRepository } from '@/modules/finance/repository';
import { DataCenterPage } from './DataCenterPage';

afterEach(async () => {
  await deleteControleDB();
});

describe('DataCenterPage import wizard', () => {
  it('previews, edits, and imports synthetic health and finance texts into IndexedDB', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/dados?tab=health']}>
        <DataCenterPage />
      </MemoryRouter>,
    );

    const healthSample = [
      '20/12',
      'Peso: 70,5kg',
      'Sono: 01h-08h',
      'Manhã: pulei',
      'Exercício: Corrida',
    ].join('\n');

    await user.type(
      document.getElementById('health-import-textarea')!,
      healthSample,
    );
    await user.click(document.getElementById('health-analyze-btn')!);

    await waitFor(() => {
      expect(screen.getByText(/pré-visualização \(1 dias\)/i)).toBeInTheDocument();
    });

    await user.click(document.getElementById('health-confirm-import-btn')!);
    await waitFor(() => {
      expect(
        screen.getByText(/1 registro importado com sucesso para saúde/i),
      ).toBeInTheDocument();
    });
    expect(await healthRepository.count()).toBe(1);

    // Switch to Finance importer
    await user.click(document.getElementById('data-tab-finance')!);
    const financeSample = [
      'Anotações gastos',
      '19,90 lanche',
      '50 - mercado (semana)',
      '',
      'Contas Pessoais',
      'Internet (12)',
    ].join('\n');

    await user.type(
      document.getElementById('finance-import-textarea')!,
      financeSample,
    );
    await user.click(document.getElementById('finance-analyze-btn')!);

    await waitFor(() => {
      expect(document.getElementById('finance-confirm-import-btn')).toBeInTheDocument();
    });

    await user.click(document.getElementById('finance-confirm-import-btn')!);
    await waitFor(() => {
      expect(
        screen.getByText(/3 itens importados com sucesso para financeiro/i),
      ).toBeInTheDocument();
    });

    expect((await financeRepository.listAllExpenses()).length).toBe(2);
    expect((await financeRepository.listBills()).length).toBe(1);
  });
});
