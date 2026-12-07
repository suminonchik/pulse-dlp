import { LayoutGroup, motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn, spring } from '../lib/motion';

export interface SegOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  title?: string;
}

interface Props<T extends string> {
  /** unique group id — scopes the shared `activePillSelection` layoutId */
  group: string;
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  layout?: boolean | 'position' | 'size';
  className?: string;
}

/** M3 segmented button with a fluid, spring-driven active pill. */
export function Segmented<T extends string>({ group, options, value, onChange, size = 'md', layout, className }: Props<T>) {
  return (
    <LayoutGroup id={group}>
      <motion.div
        layout={layout}
        transition={spring}
        className={cn(
          'no-drag bevel relative flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1',
          className,
        )}
      >
        {options.map((o) => {
          const active = o.value === value;
          return (
            <motion.button
              key={o.value}
              type="button"
              disabled={o.disabled}
              title={o.title}
              onClick={() => !o.disabled && onChange(o.value)}
              whileTap={o.disabled ? undefined : { scale: 0.94 }}
              transition={spring}
              className={cn(
                'relative min-w-0 flex-1 whitespace-nowrap rounded-full font-medium transition-colors duration-200',
                size === 'sm' ? 'px-2.5 py-1.5 text-xs sm:px-3.5 sm:text-[13px]' : 'px-2.5 py-2 text-xs sm:px-4 sm:text-sm',
                active
                  ? 'text-white'
                  : o.disabled
                    ? 'cursor-not-allowed text-muted/30 opacity-35'
                    : 'text-muted hover:text-silver',
              )}
            >
              {active && (
                <motion.span
                  layoutId="activePillSelection"
                  transition={spring}
                  className="pill-active absolute inset-0 rounded-full shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]"
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-2">
                {o.icon}
                {o.label}
              </span>
            </motion.button>
          );
        })}
      </motion.div>
    </LayoutGroup>
  );
}
