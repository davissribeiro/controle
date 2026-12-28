import { CalendarClock } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { AppointmentsModulePage } from './AppointmentsModulePage';

export const appointmentsModule: AppModule = {
  id: 'appointments',
  name: 'Compromissos',
  shortName: 'Agenda',
  description:
    'Agenda mensal com observações por evento e múltiplos lembretes configuráveis.',
  basePath: '/compromissos',
  icon: CalendarClock,
  accent: 'sky',
  order: 20,
  enabledByDefault: true,
  schemaVersion: 1,
  stores: ['appointments'],
  component: AppointmentsModulePage,
};
