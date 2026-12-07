import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Clapperboard,
  Film,
  Folder,
  FolderOpen,
  Globe,
  Music,
  Music2,
  ShieldCheck,
  Sparkles,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { cn, popIn, spring, tactile } from '../lib/motion';
import {
  CONTAINERS,
  PRESETS,
  type Container,
  type PresetId,
  type StreamType,
} from '../lib/ytdlp';
import { Segmented } from './Segmented';

/* ── Container dropdown ─────────────────────────────── */
function ContainerSelect({ value, onChange }: { value: Container; onChange: (c: Container) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <motion.button
        type="button"
        {...tactile}
        onClick={() => setOpen((o) => !o)}
        className="no-drag bevel flex h-[40px] items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] pl-3.5 pr-3 text-sm text-silver hover:text-white"
      >
        <span className="text-muted">{t.config.containerLabel}</span>
        <span className="font-mono font-semibold uppercase text-white">{value}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown size={14} />
        </motion.span>
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div
            {...popIn}
            style={{ originX: 1, originY: 0 }}
            className="glass absolute right-0 top-full z-40 mt-2 w-40 rounded-[20px] bg-neutral-900/95 p-1.5"
          >
            {CONTAINERS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  onChange(c);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-full px-3.5 py-2 text-sm transition-colors',
                  c === value ? 'bg-white/15 text-white' : 'text-silver hover:bg-white/[0.07]',
                )}
              >
                <span className="font-mono uppercase">{c}</span>
                {c === value && <Check size={14} />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Proxy Popover Pill ─────────────────────────────── */
function ProxyPopover({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const isActive = value.trim().length > 0;

  const applyProxy = () => {
    onChange(draft.trim());
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <motion.button
        type="button"
        {...tactile}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'no-drag bevel flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
          isActive
            ? 'border-white/25 bg-white/15 text-white shadow-[0_0_20px_-6px_rgba(255,255,255,0.25)]'
            : 'border-white/10 bg-white/[0.04] text-silver hover:bg-white/[0.08] hover:text-white',
        )}
      >
        <Globe size={13} className={isActive ? 'text-white' : 'text-muted'} />
        <span>{t.config.chips.proxy}</span>
        {isActive && (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-black">
            <Check size={10} strokeWidth={3} />
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            {...popIn}
            style={{ originX: 1, originY: 1 }}
            className="glass absolute bottom-full right-0 z-40 mb-2 w-72 rounded-[22px] bg-neutral-900/95 p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                {t.config.proxyModal.title}
              </span>
              {isActive && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft('');
                    onChange('');
                    setOpen(false);
                  }}
                  className="flex items-center gap-1 text-[11px] text-rose-300 hover:text-rose-200"
                >
                  <X size={11} />
                  {t.config.proxyModal.disable}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyProxy()}
                placeholder="socks5://127.0.0.1:1080"
                spellCheck={false}
                className="no-drag h-8 min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.05] px-3 font-mono text-xs text-white outline-none placeholder:text-muted focus:border-white/30"
              />
              <button
                type="button"
                onClick={applyProxy}
                className="no-drag h-8 shrink-0 rounded-full bg-white px-3 text-xs font-semibold text-black hover:bg-white/90"
              >
                {t.config.proxyModal.ok}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── M3 Expressive Toggle Chip (Fixed Circular Checkmark) ── */
function FeatureChip({
  active,
  onToggle,
  icon,
  label,
}: {
  active: boolean;
  onToggle: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <motion.button
      type="button"
      layout="position"
      transition={spring}
      {...tactile}
      onClick={onToggle}
      className={cn(
        'no-drag bevel flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors',
        active
          ? 'border-white/25 bg-white/15 text-white shadow-[0_0_20px_-6px_rgba(255,255,255,0.25)]'
          : 'border-white/10 bg-white/[0.04] text-silver hover:bg-white/[0.08] hover:text-white',
      )}
    >
      <span className={cn('mr-1.5 shrink-0', active ? 'text-white' : 'text-muted')}>{icon}</span>
      <span className="whitespace-nowrap">{label}</span>
      <AnimatePresence initial={false}>
        {active && (
          <motion.span
            key="check"
            initial={{ scale: 0, width: 0, marginLeft: 0, opacity: 0 }}
            animate={{ scale: 1, width: 16, marginLeft: 6, opacity: 1 }}
            exit={{ scale: 0, width: 0, marginLeft: 0, opacity: 0 }}
            transition={spring}
            className="flex h-4 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-black"
          >
            <Check size={10} strokeWidth={3} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* ── Quality card grid ──────────────────────────────── */
function QualityGrid({
  value,
  onChange,
  stream,
  isAudioOnlySource,
}: {
  value: PresetId;
  onChange: (p: PresetId) => void;
  stream: StreamType;
  isAudioOnlySource?: boolean;
}) {
  const { t } = useI18n();
  const preferred = stream === 'audio' ? 'audio' : 'video';
  return (
    <LayoutGroup id="quality">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
        {PRESETS.map((p) => {
          const active = p.id === value;
          const isVideoPreset = p.kind === 'video';
          const disabled = !!isAudioOnlySource && isVideoPreset;
          const dim = (p.kind !== preferred && !active) || disabled;
          return (
            <motion.button
              key={p.id}
              type="button"
              disabled={disabled}
              title={disabled ? 'Источник содержит только аудио' : undefined}
              {...(!disabled ? tactile : {})}
              onClick={() => !disabled && onChange(p.id)}
              className={cn(
                'no-drag bevel group relative flex flex-col items-start gap-1.5 rounded-[20px] border p-3 text-left transition-colors',
                active ? 'border-transparent' : 'border-white/[0.08] bg-white/[0.025] hover:bg-white/[0.05]',
                disabled ? 'cursor-not-allowed opacity-25' : dim && 'opacity-55 hover:opacity-90',
              )}
            >
              {active && (
                <motion.span
                  layoutId="activePillSelection"
                  transition={spring}
                  className="pill-active absolute inset-0 rounded-[20px] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2),0_0_32px_-8px_rgba(255,255,255,0.25)]"
                />
              )}
              <div className="relative flex w-full items-center justify-between">
                <span className={cn('transition-colors', active ? 'text-white' : 'text-muted')}>
                  {p.kind === 'video' ? <Video size={14} /> : <Music2 size={14} />}
                </span>
                <AnimatePresence>
                  {active && (
                    <motion.span
                      initial={{ scale: 0, rotate: -45 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0 }}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-black"
                    >
                      <Check size={10} strokeWidth={3} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
              <div className="relative">
                <div className="text-[17px] font-semibold leading-tight tracking-tight text-white">{p.label}</div>
                <div className="mt-0.5 text-[11px] text-muted">{t.config.presetSub[p.id]}</div>
              </div>
              <span
                className={cn(
                  'relative rounded-full border px-2 py-0.5 font-mono text-[10px] transition-colors',
                  active ? 'border-white/25 bg-white/15 text-white' : 'border-white/10 bg-white/[0.06] text-silver',
                )}
              >
                {p.badge}
              </span>
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

/* ── Main Card ──────────────────────────────────────── */
interface Props {
  stream: StreamType;
  onStream: (s: StreamType) => void;
  preset: PresetId;
  onPreset: (p: PresetId) => void;
  container: Container;
  onContainer: (c: Container) => void;
  outputDir: string;
  onSelectOutputDir: () => void;
  onOpenOutputDir: () => void;
  sponsorBlock: boolean;
  onToggleSponsorBlock: () => void;
  embedMeta: boolean;
  onToggleEmbedMeta: () => void;
  turboFragments: boolean;
  onToggleTurboFragments: () => void;
  proxyUrl: string;
  onProxyUrl: (v: string) => void;
  isAudioOnlySource?: boolean;
}

export function ConfigCard({
  stream,
  onStream,
  preset,
  onPreset,
  container,
  onContainer,
  outputDir,
  onSelectOutputDir,
  onOpenOutputDir,
  sponsorBlock,
  onToggleSponsorBlock,
  embedMeta,
  onToggleEmbedMeta,
  turboFragments,
  onToggleTurboFragments,
  proxyUrl,
  onProxyUrl,
  isAudioOnlySource,
}: Props) {
  const { t } = useI18n();
  const isAudio = stream === 'audio';

  return (
    <section className="glass flex flex-col justify-between gap-3.5 rounded-[26px] p-5">
      <div className="flex flex-col gap-2">
        <div className="label">{t.config.streamTypeLabel}</div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<StreamType>
            group="stream"
            layout
            value={stream}
            onChange={onStream}
            className="max-w-full flex-1"
            options={[
              {
                value: 'av',
                label: t.config.streamOptions.av,
                icon: <Clapperboard size={15} />,
                disabled: isAudioOnlySource,
                title: isAudioOnlySource ? 'Источник содержит только аудио' : undefined,
              },
              {
                value: 'video',
                label: t.config.streamOptions.video,
                icon: <Film size={15} />,
                disabled: isAudioOnlySource,
                title: isAudioOnlySource ? 'Источник содержит только аудио' : undefined,
              },
              { value: 'audio', label: t.config.streamOptions.audio, icon: <Music size={15} /> },
            ]}
          />
          <AnimatePresence initial={false} mode="popLayout">
            {!isAudio && (
              <motion.div
                key="container"
                initial={{ opacity: 0, scale: 0.85, x: 10 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.85, x: 10 }}
                transition={spring}
              >
                <ContainerSelect value={container} onChange={onContainer} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="label">{t.config.qualityLabel}</div>
        <QualityGrid value={preset} onChange={onPreset} stream={stream} isAudioOnlySource={isAudioOnlySource} />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <FeatureChip
              active={turboFragments}
              onToggle={onToggleTurboFragments}
              icon={<Zap size={13} />}
              label={t.config.chips.turbo}
            />
            <FeatureChip
              active={sponsorBlock}
              onToggle={onToggleSponsorBlock}
              icon={<ShieldCheck size={13} />}
              label={t.config.chips.sponsorBlock}
            />
            <FeatureChip
              active={embedMeta}
              onToggle={onToggleEmbedMeta}
              icon={<Sparkles size={13} />}
              label={t.config.chips.embedMeta}
            />
          </div>
          <ProxyPopover value={proxyUrl} onChange={onProxyUrl} />
        </div>

        <div className="bevel flex items-center justify-between gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1.5 pl-3.5 pr-1.5">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Folder size={13} className="shrink-0 text-muted" />
            <span className="shrink-0 text-muted">{t.config.folder.label}</span>
            <span className="truncate font-mono text-silver" title={outputDir || 'Downloads'}>
              {outputDir || t.config.folder.defaultName}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <motion.button
              type="button"
              {...tactile}
              onClick={onSelectOutputDir}
              className="no-drag rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-medium text-white hover:bg-white/15"
            >
              {t.config.folder.change}
            </motion.button>
            <motion.button
              type="button"
              {...tactile}
              onClick={onOpenOutputDir}
              title={t.config.folder.openTitle}
              className="no-drag grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-silver hover:bg-white/15 hover:text-white"
            >
              <FolderOpen size={13} />
            </motion.button>
          </div>
        </div>
      </div>
    </section>
  );
}
