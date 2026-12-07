import { useCallback, useEffect, useState } from 'react';
import { playCompletionChime } from '../lib/sound';
import type { DownloadCompleteResult, DownloadProgress } from '../vite-env';

export type Phase = 'idle' | 'probing' | 'downloading' | 'merging' | 'done' | 'cancelled' | 'error';

export interface DownloadEngine {
  phase: Phase;
  progress: number;
  speed: string;
  eta: string;
  downloadedStr: string;
  totalStr: string;
  playlistIndex: number | null;
  playlistTotal: number | null;
  streamStage: string | null;
  outputPath: string | null;
  error: string | null;
  busy: boolean;
  start(args: string[]): Promise<void>;
  cancel(): Promise<void>;
  reset(): void;
  openFolder(fallbackDir?: string): Promise<void>;
}

export function useRealDownload(): DownloadEngine {
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [speed, setSpeed] = useState<string>('');
  const [eta, setEta] = useState<string>('');
  const [downloadedStr, setDownloadedStr] = useState<string>('');
  const [totalStr, setTotalStr] = useState<string>('');
  const [playlistIndex, setPlaylistIndex] = useState<number | null>(null);
  const [playlistTotal, setPlaylistTotal] = useState<number | null>(null);
  const [streamStage, setStreamStage] = useState<string | null>(null);
  const [outputPath, setOutputPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!window.electronAPI) return;

    const unbindProgress = window.electronAPI.onDownloadProgress((p: DownloadProgress) => {
      if (
        p.streamStage === 'Склейка FFmpeg' ||
        p.streamStage === 'Извлечение аудио' ||
        p.streamStage === 'Конвертация аудио'
      ) {
        setPhase('merging');
      } else {
        setPhase((prev) => (prev === 'idle' || prev === 'probing' ? 'downloading' : prev));
      }

      setProgress(p.percent);
      setSpeed(p.speed);
      setEta(p.eta);
      if (p.downloadedStr) setDownloadedStr(p.downloadedStr);
      if (p.totalStr) setTotalStr(p.totalStr);
      if (typeof p.playlistIndex === 'number') setPlaylistIndex(p.playlistIndex);
      if (typeof p.playlistTotal === 'number') setPlaylistTotal(p.playlistTotal);
      if (p.streamStage) setStreamStage(p.streamStage);

      if (p.rawLine && (p.rawLine.includes('[Merger]') || p.rawLine.includes('[ExtractAudio]'))) {
        setPhase('merging');
      }
    });

    const unbindCompleted = window.electronAPI.onDownloadCompleted((res: DownloadCompleteResult) => {
      if (res.success) {
        setPhase('done');
        setProgress(100);
        setSpeed('');
        setEta('00:00');
        setStreamStage('Завершено');
        if (res.outputPath) {
          setOutputPath(res.outputPath);
        }
        setError(null);
        playCompletionChime();
      } else {
        setPhase('error');
        setError(res.error || 'Ошибка загрузки видео');
        setSpeed('');
        setEta('');
        setStreamStage(null);
      }
    });

    return () => {
      unbindProgress();
      unbindCompleted();
    };
  }, []);

  const start = useCallback(async (args: string[]) => {
    setError(null);
    setProgress(0);
    setSpeed('');
    setEta('');
    setDownloadedStr('');
    setTotalStr('');
    setPlaylistIndex(null);
    setPlaylistTotal(null);
    setStreamStage('Подключение');
    setOutputPath(null);
    setPhase('probing');

    if (!window.electronAPI) {
      // Browser mock for `npm run web`
      let p = 0;
      const interval = setInterval(() => {
        p += 5;
        setProgress(p);
        setSpeed('18.5 MB/s');
        setEta(`00:${String(Math.max(0, Math.round((100 - p) / 10))).padStart(2, '0')}`);
        setDownloadedStr(`${(p * 2).toFixed(1)} MB`);
        setTotalStr('200.0 MB');
        setStreamStage(p < 85 ? 'Поток 1 (Видео/Осн.)' : 'Склейка FFmpeg');
        setPhase(p < 85 ? 'downloading' : 'merging');
        if (p >= 100) {
          clearInterval(interval);
          setPhase('done');
          setStreamStage('Завершено');
          playCompletionChime();
        }
      }, 260);
      return;
    }

    try {
      const res = await window.electronAPI.startDownload(args);
      if (!res.started) {
        setPhase('error');
        setError(res.error || 'Не удалось запустить процесс загрузки');
      }
    } catch (err: unknown) {
      setPhase('error');
      const msg = err instanceof Error ? err.message : 'Ошибка при вызове IPC startDownload';
      setError(msg);
    }
  }, []);

  const cancel = useCallback(async () => {
    if (window.electronAPI?.cancelDownload) {
      await window.electronAPI.cancelDownload();
    }
    setPhase('cancelled');
    setSpeed('');
    setEta('');
    setStreamStage(null);
  }, []);

  const reset = useCallback(() => {
    setPhase('idle');
    setProgress(0);
    setSpeed('');
    setEta('');
    setDownloadedStr('');
    setTotalStr('');
    setPlaylistIndex(null);
    setPlaylistTotal(null);
    setStreamStage(null);
    setOutputPath(null);
    setError(null);
  }, []);

  const openFolder = useCallback(
    async (fallbackDir?: string) => {
      if (window.electronAPI?.openPath) {
        await window.electronAPI.openPath(outputPath || fallbackDir || '', fallbackDir);
      }
    },
    [outputPath],
  );

  const busy = phase === 'probing' || phase === 'downloading' || phase === 'merging';

  return {
    phase,
    progress,
    speed,
    eta,
    downloadedStr,
    totalStr,
    playlistIndex,
    playlistTotal,
    streamStage,
    outputPath,
    error,
    busy,
    start,
    cancel,
    reset,
    openFolder,
  };
}
