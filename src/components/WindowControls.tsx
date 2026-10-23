import { motion } from 'framer-motion';
import { Copy, Minus, Square, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { cn, spring } from '../lib/motion';

function CtrlButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.9 }}
      transition={spring}
      className={cn(
        'no-drag [-webkit-app-region:no-drag] grid h-7 w-7 place-items-center rounded-full text-silver transition-colors duration-200',
        className,
      )}
    >
      {children}
    </motion.button>
  );
}

export function WindowControls({ onMaximizedChange }: { onMaximizedChange?: (v: boolean) => void }) {
  const api = window.electronAPI;
  const { t } = useI18n();
  const [maximized, setMaximized] = useState(false);

  useEffect(
    () =>
      api?.onMaximizeChange((v) => {
        setMaximized(v);
        onMaximizedChange?.(v);
      }),
    [api, onMaximizedChange],
  );

  return (
    <div className="no-drag [-webkit-app-region:no-drag] flex items-center gap-2 rounded-full border border-white/10 bg-neutral-900/60 px-2 py-1 backdrop-blur-md">
      <CtrlButton label={t.window.minimize} onClick={() => api?.minimize()} className="hover:bg-amber-500/20 hover:text-amber-300">
        <Minus size={14} strokeWidth={2.2} />
      </CtrlButton>
      <CtrlButton
        label={maximized ? t.window.restore : t.window.maximize}
        onClick={() => api?.maximize()}
        className="hover:bg-emerald-500/20 hover:text-emerald-300"
      >
        {maximized ? <Copy size={12} strokeWidth={2.2} /> : <Square size={11} strokeWidth={2.4} />}
      </CtrlButton>
      <CtrlButton label={t.window.close} onClick={() => api?.close()} className="hover:bg-rose-600 hover:text-white">
        <X size={14} strokeWidth={2.2} />
      </CtrlButton>
    </div>
  );
}
