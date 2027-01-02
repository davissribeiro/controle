import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Grid3X3, KeyRound, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import type { PrivateLockConfig } from '@/core/types/entities';
import { Button, Card, cn } from '@/components/ui/primitives';
import {
  getPrivateLockConfig,
  savePrivateLock,
  validateSecret,
  verifyPrivateLock,
  type LockType,
} from '@/core/security/privateLock';

const PATTERN_NODES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function nodeCenter(node: number): { x: number; y: number } {
  const index = node - 1;
  const col = index % 3;
  const row = Math.floor(index / 3);
  return { x: 40 + col * 80, y: 40 + row * 80 };
}

function PatternPad({
  selected,
  onChange,
  disabled,
}: {
  selected: number[];
  onChange: (next: number[]) => void;
  disabled?: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    window.addEventListener('pointerup', stop);
    return () => window.removeEventListener('pointerup', stop);
  }, [dragging]);

  const addNode = (node: number) => {
    if (disabled) return;
    if (!selected.includes(node)) {
      onChange([...selected, node]);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative w-[240px] h-[240px] rounded-2xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] touch-none select-none"
        role="group"
        aria-label="Grade de padrão 3 por 3"
      >
        <svg
          viewBox="0 0 240 240"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {selected.length >= 2
            ? selected.slice(1).map((node, idx) => {
                const from = nodeCenter(selected[idx]);
                const to = nodeCenter(node);
                return (
                  <line
                    key={`${selected[idx]}-${node}`}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="var(--accent-primary)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                );
              })
            : null}
        </svg>

        <div className="grid grid-cols-3 grid-rows-3 w-full h-full">
          {PATTERN_NODES.map((node) => {
            const order = selected.indexOf(node);
            const active = order >= 0;
            return (
              <div key={node} className="flex items-center justify-center">
                <button
                  type="button"
                  id={`pattern-node-${node}`}
                  aria-label={`Ponto ${node}`}
                  aria-pressed={active}
                  disabled={disabled}
                  onPointerDown={() => {
                    setDragging(true);
                    addNode(node);
                  }}
                  onPointerEnter={() => {
                    if (dragging) addNode(node);
                  }}
                  onClick={() => addNode(node)}
                  className={cn(
                    'w-12 h-12 rounded-full flex items-center justify-center border-2 cursor-pointer transition-transform',
                    active
                      ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)] scale-105'
                      : 'bg-[var(--surface-card)] border-[var(--border-strong)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]',
                  )}
                >
                  <span
                    className={cn(
                      'font-tabular text-xs font-semibold',
                      active ? 'opacity-100' : 'opacity-60',
                    )}
                  >
                    {active ? order + 1 : '•'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
        <span>
          {selected.length === 0
            ? 'Toque ou arraste em pelo menos 4 pontos'
            : `${selected.length} ${selected.length === 1 ? 'ponto conectado' : 'pontos conectados'}`}
        </span>
        {selected.length > 0 ? (
          <button
            type="button"
            id="pattern-clear-btn"
            onClick={() => onChange([])}
            className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline cursor-pointer font-medium"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Limpar
          </button>
        ) : null}
      </div>
    </div>
  );
}

export interface PrivateLockGateControls {
  lockNow: () => void;
  openChangeLock: () => void;
  lockType: LockType;
}

export interface PrivateLockGateProps {
  setupTitle?: string;
  changeTitle?: string;
  setupDescription?: string;
  lockedTitle?: string;
  pinUnlockDescription?: string;
  patternUnlockDescription?: string;
  iconBgClassName?: string;
  onUnlockedChange?: (unlocked: boolean) => void;
  children: (controls: PrivateLockGateControls) => ReactNode;
}

export function PrivateLockGate({
  setupTitle = 'Proteger área privada',
  changeTitle = 'Alterar proteção privada',
  setupDescription = 'Escolha um PIN numérico ou padrão gráfico. A mesma senha protege Investimentos e Notas privadas.',
  lockedTitle = 'Área privada bloqueada',
  pinUnlockDescription = 'Digite seu PIN para continuar.',
  patternUnlockDescription = 'Desenhe seu padrão para continuar.',
  iconBgClassName = 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
  onUnlockedChange,
  children,
}: PrivateLockGateProps) {
  const [config, setConfig] = useState<PrivateLockConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [changingLock, setChangingLock] = useState(false);

  // Setup state
  const [setupType, setSetupType] = useState<LockType>('pin');
  const [setupStep, setSetupStep] = useState<'create' | 'confirm'>('create');
  const [firstSecret, setFirstSecret] = useState('');

  // Inputs
  const [pinInput, setPinInput] = useState('');
  const [patternNodes, setPatternNodes] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    onUnlockedChange?.(unlocked && !changingLock);
  }, [unlocked, changingLock, onUnlockedChange]);

  useEffect(() => {
    let active = true;
    getPrivateLockConfig()
      .then((saved) => {
        if (!active) return;
        setConfig(saved);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resetInputs = () => {
    setPinInput('');
    setPatternNodes([]);
    setError(null);
  };

  const currentSecret = (type: LockType) =>
    type === 'pin' ? pinInput.trim() : patternNodes.join('-');

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const secret = currentSecret(setupType);
    const validationErr = validateSecret(setupType, secret);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    if (setupStep === 'create') {
      setFirstSecret(secret);
      setSetupStep('confirm');
      setPinInput('');
      setPatternNodes([]);
      return;
    }

    if (secret !== firstSecret) {
      setError(
        setupType === 'pin'
          ? 'Os PINs não coincidem. Tente novamente.'
          : 'Os padrões não coincidem. Desenhe novamente.',
      );
      setPinInput('');
      setPatternNodes([]);
      return;
    }

    setBusy(true);
    try {
      const saved = await savePrivateLock(setupType, secret);
      setConfig(saved);
      setUnlocked(true);
      setChangingLock(false);
      setSetupStep('create');
      setFirstSecret('');
      resetInputs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar bloqueio.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setError(null);

    const attempt = currentSecret(config.type);
    if (!attempt) {
      setError(
        config.type === 'pin'
          ? 'Digite seu PIN para continuar.'
          : 'Conecte seu padrão para continuar.',
      );
      return;
    }

    setBusy(true);
    try {
      const ok = await verifyPrivateLock(config, attempt);
      if (!ok) {
        setError(
          config.type === 'pin'
            ? 'PIN incorreto. Tente novamente.'
            : 'Padrão incorreto. Tente novamente.',
        );
        setPinInput('');
        setPatternNodes([]);
        return;
      }
      setUnlocked(true);
      resetInputs();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Card className="py-12 text-center text-sm text-[var(--text-muted)]">
        Verificando proteção...
      </Card>
    );
  }

  // Unlocked view (unless user explicitly requested changing the lock)
  if (config && unlocked && !changingLock) {
    return (
      <>
        {children({
          lockNow: () => {
            setUnlocked(false);
            resetInputs();
          },
          openChangeLock: () => {
            setSetupType(config.type);
            setSetupStep('create');
            setFirstSecret('');
            resetInputs();
            setChangingLock(true);
          },
          lockType: config.type,
        })}
      </>
    );
  }

  // First-time setup OR changing lock
  if (!config || changingLock) {
    return (
      <Card className="max-w-md mx-auto p-6 space-y-5">
        <div className="text-center space-y-2">
          <div
            className={cn(
              'w-12 h-12 mx-auto rounded-2xl flex items-center justify-center',
              iconBgClassName,
            )}
          >
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {changingLock ? changeTitle : setupTitle}
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {setupStep === 'create'
              ? setupDescription
              : setupType === 'pin'
                ? 'Digite o mesmo PIN novamente para confirmar.'
                : 'Repita o mesmo padrão para confirmar.'}
          </p>
        </div>

        {setupStep === 'create' ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              id="lock-type-pin"
              aria-pressed={setupType === 'pin'}
              onClick={() => {
                setSetupType('pin');
                resetInputs();
              }}
              className={cn(
                'flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-medium cursor-pointer',
                setupType === 'pin'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                  : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
              )}
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>PIN numérico</span>
            </button>
            <button
              type="button"
              id="lock-type-pattern"
              aria-pressed={setupType === 'pattern'}
              onClick={() => {
                setSetupType('pattern');
                resetInputs();
              }}
              className={cn(
                'flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-medium cursor-pointer',
                setupType === 'pattern'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-soft-fg)]'
                  : 'bg-[var(--surface-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
              )}
            >
              <Grid3X3 className="w-4 h-4" aria-hidden="true" />
              <span>Padrão gráfico</span>
            </button>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)] text-center"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSetupSubmit} className="space-y-4">
          {setupType === 'pin' ? (
            <div className="space-y-1.5">
              <label
                htmlFor="lock-pin-input"
                className="block text-xs font-medium text-[var(--text-secondary)] text-center"
              >
                {setupStep === 'create'
                  ? 'Novo PIN (4 a 8 dígitos)'
                  : 'Confirmar PIN'}
              </label>
              <input
                id="lock-pin-input"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                autoComplete="off"
                placeholder="••••"
                value={pinInput}
                onChange={(e) =>
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))
                }
                className="w-full text-center tracking-[0.5em] text-xl font-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-3 text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          ) : (
            <PatternPad
              selected={patternNodes}
              onChange={setPatternNodes}
              disabled={busy}
            />
          )}

          <div className="flex items-center justify-center gap-2 pt-1">
            {setupStep === 'confirm' ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSetupStep('create');
                  setFirstSecret('');
                  resetInputs();
                }}
              >
                Voltar
              </Button>
            ) : changingLock ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setChangingLock(false);
                  resetInputs();
                }}
              >
                Cancelar
              </Button>
            ) : null}
            <Button type="submit" id="lock-setup-submit" disabled={busy}>
              {setupStep === 'create' ? 'Continuar' : 'Confirmar proteção'}
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  // Locked screen
  return (
    <Card className="max-w-md mx-auto p-6 space-y-5">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--surface-subtle)] text-[var(--text-primary)] flex items-center justify-center">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          {lockedTitle}
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          {config.type === 'pin'
            ? pinUnlockDescription
            : patternUnlockDescription}
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger-primary)] text-center"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleUnlockSubmit} className="space-y-4">
        {config.type === 'pin' ? (
          <div className="space-y-1.5">
            <label htmlFor="lock-unlock-pin" className="sr-only">
              Digite seu PIN
            </label>
            <input
              id="lock-unlock-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              autoComplete="off"
              placeholder="••••"
              value={pinInput}
              onChange={(e) =>
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))
              }
              className="w-full text-center tracking-[0.5em] text-xl font-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-3 text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        ) : (
          <PatternPad
            selected={patternNodes}
            onChange={setPatternNodes}
            disabled={busy}
          />
        )}

        <Button
          type="submit"
          id="lock-unlock-submit"
          disabled={busy}
          className="w-full"
        >
          {busy ? 'Verificando...' : 'Desbloquear'}
        </Button>
      </form>
    </Card>
  );
}
