import { createElement } from 'react';
import { HeartPulse } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { ModuleShellView } from '@/modules/shared/ModuleShellView';

function HealthModuleShell() {
  return createElement(ModuleShellView, { module: healthModule });
}

export const healthModule: AppModule = {
  id: 'health',
  name: 'Saúde',
  shortName: 'Saúde',
  description:
    'Registro diário de peso, sono, refeições e exercícios com evolução em gráficos e estatísticas.',
  basePath: '/saude',
  icon: HeartPulse,
  accent: 'emerald',
  order: 10,
  enabledByDefault: true,
  schemaVersion: 1,
  stores: ['health_entries'],
  component: HealthModuleShell,
  capabilities: [
    'Registro diário de peso, sono (h-h), refeições e exercícios',
    'Marcação rápida de refeições puladas e dias de descanso',
    'Gráficos de evolução de peso e duração do sono',
    'Estatísticas de refeições puladas e média semanal de treinos',
    'Importação guiada do histórico em texto',
  ],
};
