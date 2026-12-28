import { Wallet } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { FinanceModulePage } from './FinanceModulePage';

export const financeModule: AppModule = {
  id: 'finance',
  name: 'Financeiro',
  shortName: 'Finanças',
  description:
    'Gastos por categoria, contas mensais, assinaturas recorrentes, acertos familiares e patrimônio protegido.',
  basePath: '/financeiro',
  icon: Wallet,
  accent: 'amber',
  order: 30,
  enabledByDefault: true,
  schemaVersion: 1,
  stores: [
    'finance_expenses',
    'finance_categories',
    'finance_bills',
    'finance_bill_checks',
    'finance_recurring',
    'finance_settlement_people',
    'finance_settlement_items',
    'finance_investments',
  ],
  component: FinanceModulePage,
};
