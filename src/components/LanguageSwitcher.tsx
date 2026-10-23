import { LayoutGroup, motion } from 'framer-motion';
import enFlag from '../../en.png';
import ruFlag from '../../ru.png';
import uaFlag from '../../ua.png';
import { useI18n, type Lang } from '../lib/i18n';
import { cn, spring, tactile } from '../lib/motion';

const LANG_OPTIONS: { id: Lang; label: string; flag: string }[] = [
  { id: 'ua', label: 'Українська (UA)', flag: uaFlag },
  { id: 'en', label: 'English (EN)', flag: enFlag },
  { id: 'ru', label: 'Русский (RU)', flag: ruFlag },
];

export function LanguageSwitcher() {
  const { lang, setLang } = useI18n();

  return (
    <LayoutGroup id="language-switcher">
      <div className="no-drag [-webkit-app-region:no-drag] bevel flex items-center gap-1 rounded-full border border-white/10 bg-neutral-900/60 p-1 backdrop-blur-md">
        {LANG_OPTIONS.map((item) => {
          const active = item.id === lang;
          return (
            <motion.button
              key={item.id}
              type="button"
              aria-label={item.label}
              title={item.label}
              {...tactile}
              onClick={() => setLang(item.id)}
              className={cn(
                'no-drag [-webkit-app-region:no-drag] relative flex h-7 w-8 items-center justify-center rounded-full transition-colors',
                active ? 'text-white' : 'text-muted hover:text-silver',
              )}
            >
              {active && (
                <motion.span
                  layoutId="activePillSelection"
                  transition={spring}
                  className="pill-active absolute inset-0 rounded-full shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),0_0_20px_-4px_rgba(255,255,255,0.3)]"
                />
              )}
              <img
                src={item.flag}
                alt={item.id.toUpperCase()}
                draggable={false}
                className={cn(
                  'relative z-10 h-5 w-5 object-contain select-none pointer-events-none transition-all duration-200',
                  active
                    ? 'scale-105 opacity-100 drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]'
                    : 'opacity-50 transition-opacity hover:opacity-100',
                )}
              />
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
