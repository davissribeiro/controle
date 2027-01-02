import type { ReactNode } from 'react';
import {
  PrivateLockGate,
  type PrivateLockGateControls,
} from '@/components/security/PrivateLockGate';

interface InvestmentsLockGateProps {
  onUnlockedChange?: (unlocked: boolean) => void;
  children: (controls: PrivateLockGateControls) => ReactNode;
}

export function InvestmentsLockGate({
  onUnlockedChange,
  children,
}: InvestmentsLockGateProps) {
  return (
    <PrivateLockGate
      setupTitle="Proteger aba de Investimentos"
      changeTitle="Alterar proteção de Investimentos"
      setupDescription="Escolha um PIN numérico ou padrão gráfico. Ele será solicitado sempre que você abrir esta aba (e também protege Notas privadas)."
      lockedTitle="Investimentos bloqueados"
      pinUnlockDescription="Digite seu PIN para visualizar seu patrimônio."
      patternUnlockDescription="Desenhe seu padrão para visualizar seu patrimônio."
      iconBgClassName="bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
      onUnlockedChange={onUnlockedChange}
    >
      {children}
    </PrivateLockGate>
  );
}
