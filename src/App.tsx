import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Backdrop } from './components/Backdrop';
import { ConfigCard } from './components/ConfigCard';
import { FooterBadge } from './components/FooterBadge';
import { Header } from './components/Header';
import { Omnibar } from './components/Omnibar';
import { ProgressCard } from './components/ProgressCard';
import { useRealDownload } from './hooks/useRealDownload';
import { isTxtFilePath, isUrl, useVideoMetadata } from './hooks/useVideoMetadata';
import { DICTIONARY, I18nContext, LANG_STORAGE_KEY, type Lang } from './lib/i18n';
import { cn, spring } from './lib/motion';
import {
  buildArgs,
  calculateEstimateMB,
  isAudioOnlyUrl,
  PRESETS,
  type Container,
  type Mode,
  type PresetId,
  type StreamType,
} from './lib/ytdlp';

const STORAGE_KEYS = {
  outputDir: 'ytdlp.outputDir',
  sponsorBlock: 'ytdlp.sponsorBlock',
  embedMeta: 'ytdlp.embedMeta',
  turboFragments: 'ytdlp.turboFragments',
  proxyUrl: 'ytdlp.proxyUrl',
};

export default function App() {
  const [maximized, setMaximized] = useState(false);
  const [mode, setMode] = useState<Mode>('single');
  const [url, setUrl] = useState('');
  const [stream, setStream] = useState<StreamType>('av');
  const [presetId, setPresetId] = useState<PresetId>('1080p60');
  const [container, setContainer] = useState<Container>('mp4');

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'ua' || saved === 'en' || saved === 'ru') return saved;
    } catch {
      // ignore storage errors
    }
    return 'ru';
  });

  const [outputDir, setOutputDir] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.outputDir) || '';
    } catch {
      return '';
    }
  });

  const [sponsorBlock, setSponsorBlock] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.sponsorBlock) === 'true';
    } catch {
      return false;
    }
  });

  const [embedMeta, setEmbedMeta] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.embedMeta);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [turboFragments, setTurboFragments] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.turboFragments);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [proxyUrl, setProxyUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.proxyUrl) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    const platform = window.electronAPI?.platform;
    const isMismatchedPath =
      (platform === 'win32' && outputDir.startsWith('/')) ||
      (platform && platform !== 'win32' && (/^[A-Za-z]:[\\/]/.test(outputDir) || outputDir.startsWith('\\\\')));

    if ((!outputDir || isMismatchedPath) && window.electronAPI?.getDownloadsDir) {
      window.electronAPI.getDownloadsDir().then((dir) => {
        if (dir) setOutputDir(dir);
      });
    }
  }, [outputDir]);

  useEffect(() => {
    try {
      if (outputDir) localStorage.setItem(STORAGE_KEYS.outputDir, outputDir);
      localStorage.setItem(STORAGE_KEYS.sponsorBlock, String(sponsorBlock));
      localStorage.setItem(STORAGE_KEYS.embedMeta, String(embedMeta));
      localStorage.setItem(STORAGE_KEYS.turboFragments, String(turboFragments));
      localStorage.setItem(STORAGE_KEYS.proxyUrl, proxyUrl);
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [outputDir, sponsorBlock, embedMeta, turboFragments, proxyUrl, lang]);

  const t = DICTIONARY[lang];
  const i18nValue = useMemo(() => ({ lang, setLang, t }), [lang, t]);

  const { meta, batchInfo, analyzing, error: metaError } = useVideoMetadata(url, mode, proxyUrl);
  const engine = useRealDownload();
  const preset = PRESETS.find((p) => p.id === presetId)!;

  const isAudioSource = useMemo(() => {
    return isAudioOnlyUrl(url) || !!meta?.isAudioOnly;
  }, [url, meta?.isAudioOnly]);

  // Automatically switch to Audio Only when a music/audio URL or audio-only metadata is detected
  useEffect(() => {
    if (isAudioSource) {
      if (stream !== 'audio') {
        setStream('audio');
      }
      if (preset.kind !== 'audio') {
        setPresetId('mp3');
      }
    }
  }, [isAudioSource]);

  /* Keep stream type and preset kind consistent */
  const changeStream = (s: StreamType) => {
    setStream(s);
    if (s === 'audio' && preset.kind === 'video') setPresetId('mp3');
    if (s !== 'audio' && preset.kind === 'audio') setPresetId('1080p60');
  };

  const changePreset = (id: PresetId) => {
    setPresetId(id);
    const chosen = PRESETS.find((p) => p.id === id)!;
    if (chosen.kind === 'audio') setStream('audio');
    else if (stream === 'audio') setStream('av');
  };

  const changeMode = (m: Mode) => {
    setMode(m);
    if (m === 'batch') changePreset('mp3');
  };

  const handleSelectOutputDir = useCallback(async () => {
    if (!window.electronAPI?.selectDirectory) return;
    const picked = await window.electronAPI.selectDirectory(outputDir || undefined);
    if (picked) {
      setOutputDir(picked);
    }
  }, [outputDir]);

  const handleOpenOutputDir = useCallback(async () => {
    if (window.electronAPI?.openPath) {
      await window.electronAPI.openPath(outputDir || '');
    }
  }, [outputDir]);

  const config = {
    url: url.trim(),
    mode,
    stream,
    preset,
    container,
    outputDir,
    sponsorBlock,
    embedMeta,
    turboFragments,
    proxyUrl,
  };

  const args = useMemo(
    () => buildArgs(config),
    [url, mode, stream, preset, container, outputDir, sponsorBlock, embedMeta, turboFragments, proxyUrl],
  );

  /**
   * Единый динамический расчёт объёма (синхронизирован между Omnibar и ProgressCard).
   * Если длительность отсутствует (например, стрим), возвращается null.
   */
  const estimateMB = useMemo(() => {
    return calculateEstimateMB(meta?.duration, preset, stream);
  }, [meta?.duration, preset, stream]);

  const canDownload =
    !engine.busy &&
    (mode === 'batch'
      ? isUrl(url) || (isTxtFilePath(url) && (!batchInfo || batchInfo.count > 0))
      : isUrl(url));

  const handleDownload = useCallback(() => {
    if (!canDownload) return;
    engine.start(args);
  }, [canDownload, engine, args]);

  const hasInput = url.length > 0;

  const activeTitle =
    meta?.title ??
    (batchInfo ? t.omnibar.batchTitle(batchInfo.name, batchInfo.count) : null) ??
    (mode === 'batch' && url ? url : null);

  const activeQueueCount = meta?.playlistCount ?? batchInfo?.count ?? null;

  return (
    <I18nContext.Provider value={i18nValue}>
      <div
        className={cn(
          'relative h-full w-full overflow-hidden text-white select-none',
          !maximized && 'rounded-[28px] border border-white/10',
        )}
      >
        <Backdrop />

        <div className="relative z-10 flex h-full flex-col overflow-hidden">
          <Header
            mode={mode}
            onMode={changeMode}
            phase={engine.phase}
            onMaximizedChange={setMaximized}
          />

          <main className="scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-2 pt-0.5 sm:px-6">
            <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center gap-3.5">
              <motion.div layout="position" transition={spring} className="flex shrink-0 flex-col">
                <AnimatePresence initial={false}>
                  {!hasInput && (
                    <motion.div
                      key="hero"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={spring}
                      className="overflow-hidden pb-2 text-center"
                    >
                      <h1 className="text-[22px] font-semibold tracking-tight text-white sm:text-[28px]">
                        {t.hero.title}
                      </h1>
                      <p className="mt-0.5 text-xs text-muted">
                        {t.hero.subtitle}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <Omnibar
                  url={url}
                  onUrl={setUrl}
                  mode={mode}
                  onModeChange={changeMode}
                  meta={meta}
                  batchInfo={batchInfo}
                  analyzing={analyzing}
                  metaError={metaError}
                  estimateMB={estimateMB}
                  qualityLabel={preset.label}
                  outputDir={outputDir}
                  onSubmit={handleDownload}
                />
              </motion.div>

              <motion.div layout="position" transition={spring} className="grid min-h-0 grid-cols-1 gap-4 min-[880px]:grid-cols-[1.35fr_1fr]">
                <ConfigCard
                  stream={stream}
                  onStream={changeStream}
                  preset={presetId}
                  onPreset={changePreset}
                  container={container}
                  onContainer={setContainer}
                  outputDir={outputDir}
                  onSelectOutputDir={handleSelectOutputDir}
                  onOpenOutputDir={handleOpenOutputDir}
                  sponsorBlock={sponsorBlock}
                  onToggleSponsorBlock={() => setSponsorBlock((v) => !v)}
                  embedMeta={embedMeta}
                  onToggleEmbedMeta={() => setEmbedMeta((v) => !v)}
                  turboFragments={turboFragments}
                  onToggleTurboFragments={() => setTurboFragments((v) => !v)}
                  proxyUrl={proxyUrl}
                  onProxyUrl={setProxyUrl}
                  isAudioOnlySource={isAudioSource}
                />
                <ProgressCard
                  engine={engine}
                  title={activeTitle}
                  estimateMB={estimateMB}
                  playlistCount={activeQueueCount}
                  outputDir={outputDir}
                  canDownload={canDownload}
                  onDownload={handleDownload}
                />
              </motion.div>
            </div>
          </main>

          <footer className="mt-auto flex shrink-0 items-center justify-center pb-2.5 pt-1">
            <FooterBadge />
          </footer>
        </div>
      </div>
    </I18nContext.Provider>
  );
}
