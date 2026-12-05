import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

type BadgeTone = 'quiet' | 'count';
type BadgeSize = 'sm' | 'md';

const SIZE: Record<BadgeSize, string> = {
  sm: 'text-[9px]',
  md: 'text-[10px]',
};

export interface BadgeProps {
  /** `quiet` is metadata such as the version; `count` is captured traffic. */
  tone?: BadgeTone;
  size?: BadgeSize;
  className?: string;
  children: ReactNode;
}

/**
 * The popup's one piece of inline chrome: a hairline pill for short values.
 * It stays neutral on purpose — the switch is the only accent in a settings row.
 */
export function Badge({ tone = 'quiet', size = 'sm', className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-line px-1.5 py-0.5 tabular-nums',
        SIZE[size],
        tone === 'count' ? 'font-semibold text-ink' : 'font-medium text-muted',
        className,
      )}
    >
      {children}
    </span>
  );
}
