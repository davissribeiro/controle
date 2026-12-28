import { HeartPulse } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { HealthModulePage } from './HealthModulePage';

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
  component: HealthModulePage,
};
