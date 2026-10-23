import { AudioLines, Link2, ListVideo } from 'lucide-react';
import type { Phase } from '../hooks/useRealDownload';
import { useI18n } from '../lib/i18n';
import type { Mode } from '../lib/ytdlp';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Segmented } from './Segmented';
import { WindowControls } from './WindowControls';

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="bevel relative grid h-9 w-9 place-items-center rounded-[12px] border border-white/15 bg-white/10">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="white" strokeWidth={2.2}>
          <path d="M8 5.5v9.2l7-4.6z" fill="white" stroke="none" />
          <path d="M5 19h14" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-none">
        <div className="text-[15px] font-semibold tracking-tight text-white">yt-dlp</div>
        <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.2em] text-muted">studio</div>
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
    <header className="drag relative z-30 flex h-[64px] shrink-0 items-center justify-between gap-4 pl-6 pr-4">
      <div className="flex items-center gap-6">
        <Logo />
        <Segmented<Mode>
          group="mode"
          size="sm"
          value={mode}
          onChange={onMode}
          options={[
            { value: 'single', label: t.modes.single, icon: <Link2 size={14} /> },
            { value: 'playlist', label: t.modes.playlist, icon: <ListVideo size={14} /> },
            { value: 'batch', label: t.modes.batch, icon: <AudioLines size={14} /> },
          ]}
        />
      </div>
      <div className="no-drag [-webkit-app-region:no-drag] flex items-center gap-2.5">
        <LanguageSwitcher />
        <WindowControls onMaximizedChange={onMaximizedChange} />
      </div>
    </header>
  );
}
