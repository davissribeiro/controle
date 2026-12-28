import { createElement } from 'react';
import { Wallet } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { ModuleShellView } from '@/modules/shared/ModuleShellView';

function FinanceModuleShell() {
  return createElement(ModuleShellView, { module: financeModule });
}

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
  component: FinanceModuleShell,
  capabilities: [
    'Gastos do mês com categorias predefinidas, livres e observação',
    'Contas pessoais com reset automático das marcações todo mês',
    'Assinaturas recorrentes (mensal, trimestral e anual)',
    'Acertos com família, compartilhamento do resumo e rolagem de parcelas',
    'Investimentos e patrimônio com proteção por PIN ou padrão',
    'Estatísticas de evolução, médias e importação de histórico',
  ],
};
