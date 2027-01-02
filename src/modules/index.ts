import { moduleRegistry } from '@/core/modules/registry';
import { notesModule } from './notes';
import { healthModule } from './health';
import { appointmentsModule } from './appointments';
import { financeModule } from './finance';

export const BUILTIN_MODULES = [
  notesModule,
  healthModule,
  appointmentsModule,
  financeModule,
] as const;

export function registerBuiltinModules(): void {
  for (const mod of BUILTIN_MODULES) {
    if (!moduleRegistry.getById(mod.id)) {
      moduleRegistry.register(mod);
    }
  }
}
