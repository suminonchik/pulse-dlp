import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Heart } from 'lucide-react';
import { useState } from 'react';

const AUTHOR_URL = 'https://fakecrime.bio/suminonchik';

export function FooterBadge() {
  const [isHovered, setIsHovered] = useState(false);

  const handleClick = () => {
    if (window.electronAPI?.openExternal) {
      window.electronAPI.openExternal(AUTHOR_URL);
    } else {
      window.open(AUTHOR_URL, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="relative flex items-center justify-center">
      <AnimatePresence>
        {isHovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 500, damping: 28 }}
            className="pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-neutral-900/90 px-3 py-0.5 font-mono text-[11px] text-neutral-300 shadow-[0_4px_20px_rgba(0,0,0,0.5)] backdrop-blur-md"
          >
            <span className="text-white/60">→ </span>fakecrime.bio/suminonchik
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        onClick={handleClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        whileHover={{
          y: -1,
          scale: 1.03,
        }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 450, damping: 25 }}
        className="no-drag group relative flex items-center gap-1.5 rounded-full border border-white/5 bg-neutral-950/40 px-4 py-1 text-xs text-neutral-500 backdrop-blur-md transition-colors duration-200 hover:border-white/10 hover:text-white"
      >
        <span className="tracking-tight">Made with</span>

        <span className="inline-flex items-center text-rose-500">
          <Heart size={12} className="fill-rose-500/80 text-rose-500" />
        </span>

        <span className="tracking-tight">
          by{' '}
          <span className="font-medium text-neutral-300 transition-colors group-hover:text-white">
            suminonchik
          </span>
        </span>

        <ExternalLink
          size={11}
          className="ml-0.5 opacity-40 transition-opacity duration-200 group-hover:opacity-100"
        />
      </motion.button>
    </div>
  );
}
