import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Download,
  FolderOpen,
  Gauge,
  HardDrive,
  Layers,
  ListOrdered,
  Loader2,
  RotateCcw,
  Square,
  Timer,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { DownloadEngine, Phase } from '../hooks/useRealDownload';
import { useI18n } from '../lib/i18n';
import { cn, spring, tactile } from '../lib/motion';
import { fmtSize } from '../lib/ytdlp';

function PhaseBadge({ phase, streamStage }: { phase: Phase; streamStage: string | null }) {
  const { t } = useI18n();
  const translatedStage = t.progress.translateStage(streamStage);
  const label =
    (phase === 'downloading' || phase === 'merging') && translatedStage
      ? translatedStage
      : t.progress.phases[phase];

  return (
    <motion.span
      layout
      className={cn(
        'bevel flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
        phase === 'done'
          ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
          : phase === 'cancelled'
            ? 'border-amber-300/25 bg-amber-300/10 text-amber-200'
            : phase === 'error'
              ? 'border-rose-400/25 bg-rose-400/10 text-rose-200'
              : phase === 'idle'
                ? 'border-white/10 bg-white/[0.04] text-muted'
                : 'pill-active text-white',
      )}
    >
      {(phase === 'probing' || phase === 'merging') && <Loader2 size={12} className="animate-spin text-white" />}
      {phase === 'downloading' && (
        <motion.span
          className="h-1.5 w-1.5 rounded-full bg-white"
          animate={{ opacity: [1, 0.25, 1] }}
          transition={{ duration: 0.9, repeat: Infinity }}
        />
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={label}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -8, opacity: 0 }}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

function ProgressBar({ value, active }: { value: number; active: boolean }) {
  const clamped = Math.max(0, Math.min(100, isNaN(value) ? 0 : value));

  return (
    <div className="bevel relative h-3 w-full rounded-full border border-white/10 bg-white/[0.05]">
      <motion.div
        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-white/30 via-white/70 to-white"
        initial={false}
        animate={{ width: `${clamped}%` }}
        transition={spring}
      >
        <AnimatePresence>
          {clamped > 0.5 && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: active ? 1 : 0.45 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute right-0 top-1/2 h-10 w-16 -translate-y-1/2 translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.85),rgba(255,255,255,0.25)_45%,transparent)] blur-[6px]"
            />
          )}
        </AnimatePresence>
        {active && (
          <span className="absolute inset-0 overflow-hidden rounded-full">
            <motion.span
              className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent"
              animate={{ x: ['-100%', '300%'] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
            />
          </span>
        )}
      </motion.div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="bevel rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 truncate font-mono text-[13px] tabular-nums text-white" title={value}>
        {value}
      </div>
    </div>
  );
}

function formatCompactVolume(downloadedStr: string, totalStr: string): string {
  const dl = (downloadedStr || '0').trim();
  const tot = totalStr.trim();
  const dlUnitMatch = dl.match(/\s+([A-Za-z]+)$/);
  const totUnitMatch = tot.match(/\s+([A-Za-z]+)$/);
  if (dlUnitMatch && totUnitMatch && dlUnitMatch[1] === totUnitMatch[1]) {
    const dlNum = dl.slice(0, dl.length - dlUnitMatch[0].length);
    return `${dlNum} / ${tot}`;
  }
  return `${dl} / ${tot}`;
}

interface Props {
  engine: DownloadEngine;
  title: string | null;
  estimateMB: number | null;
  playlistCount?: number | null;
  outputDir: string;
  canDownload: boolean;
  onDownload: () => void;
}

export function ProgressCard({
  engine,
  title,
  estimateMB,
  playlistCount,
  outputDir,
  canDownload,
  onDownload,
}: Props) {
  const { t } = useI18n();
  const {
    phase,
    progress,
    speed,
    eta,
    downloadedStr,
    totalStr,
    playlistIndex,
    playlistTotal,
    streamStage,
    error,
    busy,
  } = engine;
  const isFinished = phase === 'done' || phase === 'cancelled' || phase === 'error';
  const translatedStage = t.progress.translateStage(streamStage);

  let volumeText = '—';
  if (totalStr) {
    volumeText = formatCompactVolume(downloadedStr, totalStr);
  } else if (estimateMB !== null && estimateMB > 0) {
    volumeText = `≈ ${fmtSize(estimateMB)}`;
  }

  const effectiveTotal = playlistTotal ?? playlistCount ?? null;
  const showQueueCounter =
    (playlistIndex !== null && effectiveTotal !== null && effectiveTotal > 1) ||
    (effectiveTotal !== null && effectiveTotal > 1);

  return (
    <section className="glass flex flex-col justify-between gap-3.5 rounded-[26px] p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="label">{t.progress.titleLabel}</div>
          <AnimatePresence>
            {showQueueCounter && (
              <motion.span
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-mono text-[11px] text-white"
              >
                <ListOrdered size={11} />
                {playlistIndex ? `${playlistIndex} / ${effectiveTotal}` : t.progress.inQueue(effectiveTotal!)}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <PhaseBadge phase={phase} streamStage={streamStage} />
      </div>

      <div className="min-h-[36px]">
        <div className={cn('line-clamp-2 text-[14px] font-medium leading-snug', title ? 'text-silver' : 'text-muted')}>
          {title ?? t.progress.noActiveDownloads}
        </div>
      </div>

      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-1 font-semibold tabular-nums tracking-tight">
          <span className="text-[48px] leading-none text-white">{Math.floor(progress || 0)}</span>
          <span className="text-xl text-silver">.{((progress || 0) % 1).toFixed(1).slice(2)}%</span>
        </div>

        <AnimatePresence mode="popLayout">
          {phase === 'done' ? (
            <motion.div
              key="done-icon"
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              className="mb-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black shadow-[0_0_30px_-4px_rgba(255,255,255,0.6)]"
            >
              <Check size={20} strokeWidth={3} />
            </motion.div>
          ) : busy && translatedStage ? (
            <motion.div
              key="stage-pill"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mb-1 flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-muted"
            >
              <Layers size={12} className="text-silver" />
              <span>{translatedStage}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <ProgressBar value={progress} active={phase === 'downloading' || phase === 'merging'} />

      <div className="grid grid-cols-3 gap-2">
        <Stat
          icon={<Gauge size={11} />}
          label={t.progress.stats.speed}
          value={speed || (phase === 'merging' ? 'FFmpeg' : busy ? t.progress.stats.calculating : '—')}
        />
        <Stat
          icon={<Timer size={11} />}
          label={t.progress.stats.eta}
          value={eta || (phase === 'merging' ? '~00:02' : busy ? t.progress.stats.calculating : '—')}
        />
        <Stat
          icon={<HardDrive size={11} />}
          label={t.progress.stats.volume}
          value={volumeText}
        />
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-start gap-2 rounded-[16px] border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-rose-400" />
              <div className="line-clamp-2 break-all">{error}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-auto flex gap-2.5 pt-0.5">
        <AnimatePresence mode="popLayout" initial={false}>
          {busy ? (
            <motion.button
              key="cancel"
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              {...tactile}
              onClick={engine.cancel}
              className="no-drag bevel flex h-13 flex-1 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 py-3.5 text-[15px] font-semibold text-white hover:bg-white/15"
            >
              <Square size={14} className="fill-white" />
              {t.progress.buttons.cancel}
            </motion.button>
          ) : (
            <motion.button
              key="download"
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: canDownload ? 1 : 0.4, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              {...(canDownload ? tactile : {})}
              disabled={!canDownload}
              onClick={onDownload}
              className="no-drag flex h-13 flex-1 items-center justify-center gap-2 rounded-full bg-white py-3.5 text-[15px] font-semibold text-black shadow-[0_0_36px_-8px_rgba(255,255,255,0.55),inset_0_1px_0_0_rgba(255,255,255,0.9)] disabled:cursor-not-allowed"
            >
              {isFinished ? <RotateCcw size={17} /> : <Download size={18} />}
              {isFinished ? t.progress.buttons.downloadAgain : t.progress.buttons.download}
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {phase === 'done' && (
            <motion.button
              key="folder"
              type="button"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 52 }}
              exit={{ opacity: 0, width: 0 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => engine.openFolder(outputDir)}
              title={t.progress.buttons.openFolderTitle}
              className="no-drag bevel grid h-[52px] shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/15"
            >
              <FolderOpen size={18} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
