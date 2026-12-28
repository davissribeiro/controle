import { createElement } from 'react';
import { CalendarClock } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { ModuleShellView } from '@/modules/shared/ModuleShellView';

function AppointmentsModuleShell() {
  return createElement(ModuleShellView, { module: appointmentsModule });
}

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
  component: AppointmentsModuleShell,
  capabilities: [
    'Calendário mensal e lista detalhada por dia',
    'Observações importantes em cada compromisso (ex.: exames a levar)',
    'Múltiplos lembretes combináveis por evento',
    'Opções como dia anterior às Xh, Xh antes ou no horário',
  ],
};
