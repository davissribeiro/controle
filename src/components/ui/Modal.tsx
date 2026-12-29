import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button, cn } from './primitives';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  titleId: string;
  isDirty?: boolean;
  maxWidthClass?: string;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
}

/**
 * Reusable accessible modal dialog with unsaved-changes protection.
 * Clicking outside, pressing Escape, or tapping the close button prompts
 * confirmation whenever `isDirty` is true.
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  titleId,
  isDirty = false,
  maxWidthClass = 'sm:max-w-lg',
  footer,
  children,
  bodyClassName,
}: ModalProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
    }
  }, [open]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (confirmDiscard) {
          setConfirmDiscard(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmDiscard, requestClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        className={cn(
          'relative w-full max-h-[92dvh] flex flex-col bg-[var(--surface-card)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] overflow-hidden',
          maxWidthClass,
        )}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-semibold text-[var(--text-primary)] truncate"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Fechar formulário"
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {confirmDiscard ? (
          <div
            role="alertdialog"
            aria-label="Confirmar descarte de alterações"
            className="px-5 py-3 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Há alterações não salvas. Deseja descartar?</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmDiscard(false)}
              >
                Continuar editando
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
              >
                Descartar
              </Button>
            </div>
          </div>
        ) : null}

        <div className={cn('flex-1 overflow-y-auto', bodyClassName)}>
          {children}
        </div>

        {footer ? (
          <div className="px-5 py-4 safe-bottom border-t border-[var(--border-subtle)] bg-[var(--surface-card)] shrink-0">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
