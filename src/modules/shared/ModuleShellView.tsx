import { CheckCircle2 } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
} from '@/components/ui/primitives';

export function ModuleShellView({ module }: { module: AppModule }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={module.name}
        description={module.description}
        actions={<Badge tone={module.accent}>Módulo ativo</Badge>}
      />

      <EmptyState
        icon={module.icon}
        accent={module.accent}
        title={`Área de ${module.name} pronta para uso`}
        description="A base de armazenamento e navegação deste módulo já está estruturada. Os formulários, visões e estatísticas entram na etapa dedicada deste módulo."
      />

      {module.capabilities && module.capabilities.length > 0 ? (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Recursos previstos nesta área
          </h2>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {module.capabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]"
              >
                <CheckCircle2
                  className="w-4 h-4 mt-0.5 shrink-0 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
