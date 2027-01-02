import type { MouseEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { ExternalLink } from 'lucide-react';
import { openExternalUrl } from '@/core/platform/links';
import { cn } from '@/components/ui/primitives';
import { parseFreeformBlocks, tokenizeTextWithLinks } from '../utils';

function handleLinkClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
  e.stopPropagation();
  try {
    if (Capacitor.isNativePlatform()) {
      e.preventDefault();
      void openExternalUrl(href);
    }
  } catch {
    // Allow native browser anchor navigation on web
  }
}

export function LinkedText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const tokens = tokenizeTextWithLinks(text);
  if (tokens.length === 0) return null;

  return (
    <span className={className}>
      {tokens.map((token, idx) =>
        token.type === 'link' ? (
          <a
            key={`${idx}-${token.href}`}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => handleLinkClick(e, token.href)}
            className="inline-flex items-baseline gap-0.5 text-[var(--accent-primary)] underline decoration-[var(--accent-primary)]/50 underline-offset-2 hover:decoration-[var(--accent-primary)] break-all"
          >
            <span>{token.label}</span>
            <ExternalLink
              className="w-3 h-3 shrink-0 self-center opacity-75"
              aria-hidden="true"
            />
          </a>
        ) : (
          <span key={idx}>{token.value}</span>
        ),
      )}
    </span>
  );
}

export function FreeformNoteContent({
  content,
  compact = false,
  className,
}: {
  content: string;
  compact?: boolean;
  className?: string;
}) {
  const allBlocks = parseFreeformBlocks(content);
  if (allBlocks.length === 0) {
    return (
      <p className="text-xs italic text-[var(--text-muted)]">
        Nota sem conteúdo.
      </p>
    );
  }

  const maxBlocks = compact ? 4 : allBlocks.length;
  const visibleBlocks = allBlocks.slice(0, maxBlocks);
  const truncatedBlocks = allBlocks.length > maxBlocks;

  return (
    <div
      className={cn(
        'space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed break-words',
        className,
      )}
    >
      {visibleBlocks.map((block, bIdx) => {
        if (block.type === 'list') {
          const maxItems = compact ? 5 : block.items.length;
          const items = block.items.slice(0, maxItems);
          const remaining = block.items.length - items.length;
          return (
            <ul
              key={bIdx}
              className="list-disc pl-5 space-y-1 marker:text-[var(--accent-primary)]"
            >
              {items.map((item, iIdx) => (
                <li key={iIdx} className="pl-0.5">
                  <LinkedText text={item} />
                </li>
              ))}
              {remaining > 0 ? (
                <li className="list-none -ml-5 text-xs text-[var(--text-muted)] pt-0.5">
                  +{remaining} {remaining === 1 ? 'item' : 'itens'}...
                </li>
              ) : null}
            </ul>
          );
        }

        const maxLines = compact ? 4 : block.lines.length;
        const lines = block.lines.slice(0, maxLines);
        return (
          <p key={bIdx} className="whitespace-pre-wrap">
            {lines.map((line, lIdx) => (
              <span key={lIdx}>
                {lIdx > 0 ? <br /> : null}
                <LinkedText text={line} />
              </span>
            ))}
            {block.lines.length > maxLines ? '…' : null}
          </p>
        );
      })}
      {truncatedBlocks ? (
        <p className="text-xs text-[var(--text-muted)]">
          Toque para ver a nota completa...
        </p>
      ) : null}
    </div>
  );
}
