import { AudioLines, Link2, ListVideo } from 'lucide-react';
import type { Phase } from '../hooks/useRealDownload';
import { useI18n } from '../lib/i18n';
import type { Mode } from '../lib/ytdlp';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Segmented } from './Segmented';
import { WindowControls } from './WindowControls';

function Logo() {
  return (
    <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
      <div className="bevel relative grid h-9 w-9 shrink-0 place-items-center rounded-[12px] border border-white/15 bg-white/10">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="white" strokeWidth={2.2}>
          <path d="M8 5.5v9.2l7-4.6z" fill="white" stroke="none" />
          <path d="M5 19h14" strokeLinecap="round" />
        </svg>
      </div>
      <div className="hidden leading-none min-[540px]:block">
        <div className="text-[15px] font-semibold tracking-tight text-white">Pulse</div>
        <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.2em] text-muted">DLP</div>
      </div>
    </div>
  );
}

interface Props {
  mode: Mode;
  onMode: (m: Mode) => void;
  phase?: Phase;
  onMaximizedChange: (v: boolean) => void;
}

export function Header({ mode, onMode, onMaximizedChange }: Props) {
  const { t } = useI18n();

  return (
    <header className="drag relative z-30 flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-2 py-2 pl-4 pr-3 sm:h-[64px] sm:flex-nowrap sm:gap-4 sm:py-0 sm:pl-6 sm:pr-4">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-5">
        <Logo />
        <Segmented<Mode>
          group="mode"
          size="sm"
          value={mode}
          onChange={onMode}
          className="min-w-0 max-w-full overflow-x-auto"
          options={[
            { value: 'single', label: t.modes.single, icon: <Link2 size={14} /> },
            { value: 'playlist', label: t.modes.playlist, icon: <ListVideo size={14} /> },
            { value: 'batch', label: t.modes.batch, icon: <AudioLines size={14} /> },
          ]}
        />
      </div>
      <div className="no-drag [-webkit-app-region:no-drag] flex shrink-0 items-center gap-2 sm:gap-2.5">
        <LanguageSwitcher />
        <WindowControls onMaximizedChange={onMaximizedChange} />
      </div>
    </header>
  );
}
