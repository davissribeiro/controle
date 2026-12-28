import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { ModuleAccent } from '@/core/modules/types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export const MODULE_ACCENT_STYLES: Record<
  ModuleAccent,
  {
    iconBg: string;
    iconText: string;
    badgeBg: string;
    badgeText: string;
    activeNav: string;
  }
> = {
  emerald: {
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    iconText: 'text-emerald-700 dark:text-emerald-300',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    badgeText: 'text-emerald-800 dark:text-emerald-300',
    activeNav: 'text-emerald-700 dark:text-emerald-300',
  },
  sky: {
    iconBg: 'bg-sky-50 dark:bg-sky-950/60',
    iconText: 'text-sky-700 dark:text-sky-300',
    badgeBg: 'bg-sky-50 dark:bg-sky-950/60',
    badgeText: 'text-sky-800 dark:text-sky-300',
    activeNav: 'text-sky-700 dark:text-sky-300',
  },
  amber: {
    iconBg: 'bg-amber-50 dark:bg-amber-950/60',
    iconText: 'text-amber-700 dark:text-amber-300',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/60',
    badgeText: 'text-amber-800 dark:text-amber-300',
    activeNav: 'text-amber-700 dark:text-amber-300',
  },
  rose: {
    iconBg: 'bg-rose-50 dark:bg-rose-950/60',
    iconText: 'text-rose-700 dark:text-rose-300',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/60',
    badgeText: 'text-rose-800 dark:text-rose-300',
    activeNav: 'text-rose-700 dark:text-rose-300',
  },
  teal: {
    iconBg: 'bg-teal-50 dark:bg-teal-950/60',
    iconText: 'text-teal-700 dark:text-teal-300',
    badgeBg: 'bg-teal-50 dark:bg-teal-950/60',
    badgeText: 'text-teal-800 dark:text-teal-300',
    activeNav: 'text-teal-700 dark:text-teal-300',
  },
};

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] shadow-xs',
  secondary:
    'bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
  danger:
    'bg-[var(--danger-soft)] text-[var(--danger-primary)] hover:opacity-90',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-medium cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ interactive, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'surface-card rounded-2xl p-5',
        interactive &&
          'hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-elevated)] cursor-pointer',
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: ModuleAccent | 'neutral';
  className?: string;
}) {
  const toneClass =
    tone === 'neutral'
      ? 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
      : `${MODULE_ACCENT_STYLES[tone].badgeBg} ${MODULE_ACCENT_STYLES[tone].badgeText}`;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
        toneClass,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-[var(--border-subtle)]">
      <div className="space-y-1 min-w-0">
        <h1 className="text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </header>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  accent = 'teal',
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  accent?: ModuleAccent;
  action?: ReactNode;
}) {
  const accentStyle = MODULE_ACCENT_STYLES[accent];
  return (
    <div className="surface-card rounded-2xl px-6 py-10 sm:py-12 text-center flex flex-col items-center justify-center gap-3">
      <div
        className={cn(
          'w-12 h-12 rounded-2xl flex items-center justify-center',
          accentStyle.iconBg,
          accentStyle.iconText,
        )}
      >
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {description}
        </p>
      </div>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}
