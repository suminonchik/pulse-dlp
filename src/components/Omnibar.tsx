import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderSearch,
  HardDrive,
  ImageDown,
  Link2,
  ListVideo,
  Loader2,
  Play,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { isUrl } from '../hooks/useVideoMetadata';
import { useI18n } from '../lib/i18n';
import { cn, spring, tactile } from '../lib/motion';
import { fmtSize, type Mode } from '../lib/ytdlp';
import type { BatchFileInfo, VideoMetadata } from '../vite-env';

interface Props {
  url: string;
  onUrl: (v: string) => void;
  mode: Mode;
  onModeChange?: (m: Mode) => void;
  meta: VideoMetadata | null;
  batchInfo: BatchFileInfo | null;
  analyzing: boolean;
  metaError?: string | null;
  estimateMB: number | null;
  qualityLabel: string;
  outputDir: string;
  onSubmit: () => void;
}

function Thumb({ meta, outputDir }: { meta: VideoMetadata; outputDir: string }) {
  const { t } = useI18n();
  const [broken, setBroken] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const [coverSaved, setCoverSaved] = useState(false);

  const handleSaveThumbnail = async () => {
    if (!meta.thumbnail || savingCover) return;
    setSavingCover(true);
    try {
      if (window.electronAPI?.saveThumbnail) {
        const res = await window.electronAPI.saveThumbnail({
          thumbnailUrl: meta.thumbnail,
          title: meta.title,
          outputDir,
        });
        if (res.success) {
          setCoverSaved(true);
          if (res.filePath && window.electronAPI.openPath) {
            window.electronAPI.openPath(res.filePath);
          }
          setTimeout(() => setCoverSaved(false), 2500);
        }
      } else {
        window.open(meta.thumbnail, '_blank', 'noopener,noreferrer');
        setCoverSaved(true);
        setTimeout(() => setCoverSaved(false), 2000);
      }
    } finally {
      setSavingCover(false);
    }
  };

  return (
    <div className="group/thumb relative aspect-video w-[132px] shrink-0 overflow-hidden rounded-[16px] border border-white/10 bg-gradient-to-br from-neutral-700/60 via-neutral-900 to-black sm:w-[184px]">
      {meta.thumbnail && !broken ? (
        <img
          src={meta.thumbnail}
          onError={() => setBroken(true)}
          className="h-full w-full object-cover grayscale-[20%] transition-transform duration-300 group-hover/thumb:scale-105"
          draggable={false}
          alt=""
        />
      ) : (
        <div className="grid h-full w-full place-items-center">
          <div className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md">
            {meta.isPlaylist ? (
              <ListVideo size={17} className="text-white" />
            ) : (
              <Play size={17} className="translate-x-[1px] fill-white text-white" />
            )}
          </div>
        </div>
      )}

      {meta.thumbnail && !broken && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 backdrop-blur-[2px] transition-opacity duration-200 group-hover/thumb:opacity-100">
          <motion.button
            type="button"
            {...tactile}
            onClick={handleSaveThumbnail}
            className="no-drag bevel flex items-center gap-1.5 rounded-full border border-white/25 bg-neutral-900/85 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md hover:bg-white hover:text-black"
          >
            {savingCover ? (
              <Loader2 size={13} className="animate-spin" />
            ) : coverSaved ? (
              <Check size={13} strokeWidth={3} />
            ) : (
              <ImageDown size={13} />
            )}
            <span>{coverSaved ? t.omnibar.coverSaved : t.omnibar.downloadCover}</span>
          </motion.button>
        </div>
      )}

      {meta.isPlaylist && meta.playlistCount ? (
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-black/80 px-2 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-md">
          <ListVideo size={10} />
          {t.omnibar.tracksCount(meta.playlistCount)}
        </span>
      ) : meta.durationFormatted ? (
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur-md">
          {meta.durationFormatted}
        </span>
      ) : null}
    </div>
  );
}

function MetaPill({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="bevel flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-xs text-silver">
      {icon}
      {children}
    </span>
  );
}

function Skeleton() {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3.5">
      <div className="aspect-video w-[184px] shrink-0 animate-pulse rounded-[16px] bg-white/[0.06]" />
      <div className="flex flex-1 flex-col gap-2.5">
        <div className="h-4 w-3/4 animate-pulse rounded-full bg-white/[0.08]" />
        <div className="h-3 w-1/3 animate-pulse rounded-full bg-white/[0.06]" />
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <Loader2 size={13} className="animate-spin text-white" />
          {t.omnibar.analyzing}
        </div>
      </div>
    </div>
  );
}

export function Omnibar({
  url,
  onUrl,
  mode,
  onModeChange,
  meta,
  batchInfo,
  analyzing,
  metaError,
  estimateMB,
  qualityLabel,
  outputDir,
  onSubmit,
}: Props) {
  const { t } = useI18n();
  const [dragging, setDragging] = useState(false);
  const [clipboardReadyUrl, setClipboardReadyUrl] = useState<string | null>(null);
  const lastHandledClipboardRef = useRef<string>('');
  const showPreview = analyzing || !!meta || !!batchInfo || !!metaError;

  const applyPastedUrl = (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned) return;
    lastHandledClipboardRef.current = cleaned;
    setClipboardReadyUrl(null);
    onUrl(cleaned);
    if (/[?&]list=/.test(cleaned) && !/[?&]v=/.test(cleaned) && mode === 'single' && onModeChange) {
      onModeChange('playlist');
    }
  };

  // Smart Clipboard Watcher on window focus
  useEffect(() => {
    const checkClipboard = async () => {
      try {
        let text = '';
        if (window.electronAPI?.readClipboard) {
          text = await window.electronAPI.readClipboard();
        } else if (navigator.clipboard?.readText && document.hasFocus()) {
          text = await navigator.clipboard.readText();
        }
        const cleaned = text.trim();
        if (!cleaned || !isUrl(cleaned)) {
          setClipboardReadyUrl(null);
          return;
        }

        if (cleaned === url.trim()) {
          setClipboardReadyUrl(null);
          return;
        }

        if (!url.trim() && cleaned !== lastHandledClipboardRef.current) {
          applyPastedUrl(cleaned);
        } else {
          setClipboardReadyUrl(cleaned);
        }
      } catch {
        // ignore clipboard permission errors
      }
    };

    window.addEventListener('focus', checkClipboard);
    return () => window.removeEventListener('focus', checkClipboard);
  }, [url, mode]);

  const handlePaste = async () => {
    try {
      let text = '';
      if (window.electronAPI?.readClipboard) {
        text = await window.electronAPI.readClipboard();
      } else if (navigator.clipboard?.readText) {
        text = await navigator.clipboard.readText();
      }
      if (text && text.trim()) {
        applyPastedUrl(text);
      }
    } catch (err) {
      console.warn('Clipboard read failed:', err);
    }
  };

  const handleClear = () => {
    if (url.trim()) {
      lastHandledClipboardRef.current = url.trim();
    }
    onUrl('');
  };

  const handleSelectBatchFile = async () => {
    if (!window.electronAPI?.selectBatchFile) return;
    const picked = await window.electronAPI.selectBatchFile();
    if (picked) {
      onUrl(picked.path);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      const file = files[0] as File & { path?: string };
      const filePath = window.electronAPI?.getPathForFile?.(file) || file.path || '';
      if (filePath && /\.txt$/i.test(filePath)) {
        if (mode !== 'batch' && onModeChange) onModeChange('batch');
        onUrl(filePath);
        return;
      }
    }

    const droppedText = e.dataTransfer?.getData('text/plain');
    if (droppedText && droppedText.trim()) {
      applyPastedUrl(droppedText);
    }
  };

  const authorName = meta?.uploader || meta?.channel;
  const hasDuration = typeof meta?.duration === 'number' && meta.duration > 0;
  const dynamicSizeText =
    hasDuration && estimateMB !== null && estimateMB > 0
      ? `≈ ${fmtSize(estimateMB)}`
      : null;

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        'glass relative rounded-[26px] p-2 transition-colors',
        dragging && 'border-white/35 bg-white/[0.09] shadow-[0_0_40px_-8px_rgba(255,255,255,0.3)]',
      )}
    >
      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-1.5 z-30 flex items-center justify-center gap-2.5 rounded-[20px] border border-dashed border-white/35 bg-neutral-950/85 text-sm font-medium text-white backdrop-blur-md"
          >
            <Upload size={18} />
            {t.omnibar.dropHint}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2">
        <div className="bevel group flex h-[48px] min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] pl-3.5 pr-2 transition-colors focus-within:border-white/25 focus-within:bg-white/[0.07] sm:h-[52px] sm:gap-3 sm:pl-4">
          {mode === 'batch' ? (
            <FileText size={17} className="shrink-0 text-white/80" />
          ) : mode === 'playlist' ? (
            <ListVideo size={17} className="shrink-0 text-white/80" />
          ) : (
            <Link2 size={17} className="shrink-0 text-muted transition-colors group-focus-within:text-white" />
          )}
          <input
            value={url}
            onChange={(e) => onUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
            placeholder={t.omnibar.placeholder[mode]}
            spellCheck={false}
            className="no-drag h-full min-w-0 flex-1 bg-transparent text-[14px] text-white outline-none placeholder:text-muted"
          />
          <AnimatePresence>
            {url && (
              <motion.button
                type="button"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                whileTap={{ scale: 0.9 }}
                onClick={handleClear}
                className="no-drag grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-white/10 hover:text-white"
              >
                <X size={15} />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {mode === 'batch' && (
            <motion.button
              key="batch-btn"
              type="button"
              initial={{ opacity: 0, scale: 0.85, x: 10 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.85, x: 10 }}
              {...tactile}
              onClick={handleSelectBatchFile}
              className="no-drag bevel flex h-[48px] shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3.5 text-sm font-medium text-white hover:bg-white/15 sm:h-[52px] sm:px-4"
            >
              <FolderSearch size={16} />
              <span className="hidden sm:inline">{t.omnibar.selectTxt}</span>
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          {...tactile}
          onClick={handlePaste}
          title={clipboardReadyUrl ? t.omnibar.pasteNewUrlTitle(clipboardReadyUrl) : t.omnibar.pasteTitle}
          className={cn(
            'no-drag bevel relative flex h-[48px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium text-white transition-colors sm:h-[52px] sm:px-5',
            clipboardReadyUrl
              ? 'border-white/35 bg-white/20 shadow-[0_0_24px_-6px_rgba(255,255,255,0.4)]'
              : 'border-white/15 bg-white/10 hover:bg-white/15',
          )}
        >
          <ClipboardPaste size={16} />
          <span className="hidden min-[520px]:inline">{t.omnibar.paste}</span>
          {clipboardReadyUrl && (
            <span className="h-2 w-2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
          )}
        </motion.button>
      </div>

      <AnimatePresence initial={false}>
        {showPreview && (
          <motion.div
            key="preview"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={spring}
            className="overflow-hidden"
          >
            <motion.div
              initial={{ y: 14, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 8, scale: 0.98 }}
              transition={spring}
              className="px-2 pb-1 pt-2.5"
            >
              <AnimatePresence mode="wait" initial={false}>
                {analyzing ? (
                  <motion.div key="sk" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <Skeleton />
                  </motion.div>
                ) : batchInfo ? (
                  <motion.div
                    key={batchInfo.path}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-3.5 rounded-[18px] border border-white/10 bg-white/[0.03] p-3"
                  >
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-white/15 bg-white/[0.07] text-white">
                      <FileSpreadsheet size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-white">{batchInfo.name}</span>
                        <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-mono text-[11px] text-white">
                          {t.omnibar.linksCount(batchInfo.count)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted">{batchInfo.path}</div>
                    </div>
                  </motion.div>
                ) : meta ? (
                  <motion.div
                    key={meta.id || meta.url}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-3.5"
                  >
                    <Thumb meta={meta} outputDir={outputDir} />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-1 text-[15px] font-semibold leading-snug text-white">
                        {meta.title}
                      </div>

                      {authorName && (
                        <div className="mt-1 flex items-center gap-2 text-xs text-silver">
                          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/15 text-[9px] font-bold">
                            {authorName[0]?.toUpperCase() || 'A'}
                          </span>
                          <span className="truncate">{authorName}</span>
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {meta.isPlaylist && meta.playlistCount && (
                          <MetaPill icon={<ListVideo size={11} />}>
                            {t.omnibar.playlistBadge(meta.playlistCount)}
                          </MetaPill>
                        )}
                        {meta.durationFormatted && (
                          <MetaPill icon={<Clock size={11} />}>{meta.durationFormatted}</MetaPill>
                        )}
                        {meta.viewCountFormatted && (
                          <MetaPill icon={<Eye size={11} />}>{t.omnibar.viewsCount(meta.viewCountFormatted)}</MetaPill>
                        )}
                        {dynamicSizeText && (
                          <MetaPill icon={<HardDrive size={11} />}>
                            {dynamicSizeText}
                            <span className="text-muted">· {qualityLabel}</span>
                          </MetaPill>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ) : metaError ? (
                  <motion.div
                    key="err"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 rounded-[16px] border border-amber-500/20 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200"
                  >
                    <AlertCircle size={14} className="shrink-0 text-amber-300" />
                    <span className="line-clamp-1">{metaError}</span>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
