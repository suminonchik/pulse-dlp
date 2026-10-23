import { useEffect, useRef, useState } from 'react';
import type { Mode } from '../lib/ytdlp';
import type { BatchFileInfo, VideoMetadata } from '../vite-env';

export const isUrl = (s: string): boolean => /^https?:\/\/[^\s.]+\.\S+/i.test(s.trim());
export const isTxtFilePath = (s: string): boolean => /\.txt$/i.test(s.trim());

export function useVideoMetadata(url: string, mode: Mode, proxyUrl: string) {
  const [meta, setMeta] = useState<VideoMetadata | null>(null);
  const [batchInfo, setBatchInfo] = useState<BatchFileInfo | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const activeRequestId = useRef<number>(0);

  useEffect(() => {
    const trimmed = url.trim();

    if (!trimmed) {
      setMeta(null);
      setBatchInfo(null);
      setAnalyzing(false);
      setError(null);
      return;
    }

    const currentId = ++activeRequestId.current;

    // If user is in Batch mode and provided a local .txt file path
    if ((mode === 'batch' || isTxtFilePath(trimmed)) && !isUrl(trimmed)) {
      if (!isTxtFilePath(trimmed)) {
        setMeta(null);
        setBatchInfo(null);
        setAnalyzing(false);
        setError(null);
        return;
      }

      setAnalyzing(true);
      setError(null);

      const timer = setTimeout(async () => {
        if (!window.electronAPI?.inspectBatchFile) {
          if (activeRequestId.current === currentId) {
            setBatchInfo({
              path: trimmed,
              name: trimmed.split(/[\\/]/).pop() || 'links.txt',
              count: 12,
              sampleUrls: ['https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
            });
            setMeta(null);
            setAnalyzing(false);
          }
          return;
        }

        try {
          const info = await window.electronAPI.inspectBatchFile(trimmed);
          if (activeRequestId.current !== currentId) return;
          if (info) {
            setBatchInfo(info);
            setMeta(null);
            if (info.count === 0) {
              setError('В выбранном .txt файле не найдено валидных http/https ссылок');
            } else {
              setError(null);
            }
          } else {
            setBatchInfo(null);
            setError('Не удалось прочитать .txt файл со списком ссылок');
          }
        } catch (err: unknown) {
          if (activeRequestId.current !== currentId) return;
          setBatchInfo(null);
          setError(err instanceof Error ? err.message : 'Ошибка чтения .txt файла');
        } finally {
          if (activeRequestId.current === currentId) {
            setAnalyzing(false);
          }
        }
      }, 250);

      return () => clearTimeout(timer);
    }

    // Standard URL metadata parsing (Single video or Playlist)
    if (!isUrl(trimmed)) {
      setMeta(null);
      setBatchInfo(null);
      setAnalyzing(false);
      setError(null);
      return;
    }

    setBatchInfo(null);
    setAnalyzing(true);
    setError(null);

    const isPlaylist = mode === 'playlist' || (/[?&]list=/.test(trimmed) && !/[?&]v=/.test(trimmed));

    const timer = setTimeout(async () => {
      if (!window.electronAPI?.getMetadata) {
        // Fallback for browser development mode
        if (activeRequestId.current === currentId) {
          setMeta({
            id: 'dev-demo',
            url: trimmed,
            title: isPlaylist ? 'Demo Playlist · M3 Expressive Collection' : 'Sample Video in Browser Mode',
            uploader: 'Demo Channel',
            channel: 'Demo Channel',
            duration: 213,
            durationFormatted: '03:33',
            viewCount: 1250000,
            viewCountFormatted: '1.2M',
            filesizeApprox: 45000000,
            filesizeApproxFormatted: '42.9 MB',
            isPlaylist,
            playlistCount: isPlaylist ? 8 : undefined,
            playlistEntries: isPlaylist
              ? [
                  { index: 1, title: '01. Glassmorphism & Spring Motion', durationFormatted: '03:12' },
                  { index: 2, title: '02. Monochrome Tactile Surfaces', durationFormatted: '04:05' },
                  { index: 3, title: '03. High-Bitrate Opus Audio', durationFormatted: '02:48' },
                ]
              : undefined,
          });
          setAnalyzing(false);
        }
        return;
      }

      try {
        const res = await window.electronAPI.getMetadata(trimmed, {
          isPlaylist,
          proxy: proxyUrl.trim() || undefined,
        });
        if (activeRequestId.current !== currentId) return;

        if (res.success && res.data) {
          setMeta(res.data);
          setError(null);
        } else {
          setMeta(null);
          setError(res.error || 'Не удалось получить метаданные видео');
        }
      } catch (err: unknown) {
        if (activeRequestId.current !== currentId) return;
        const msg = err instanceof Error ? err.message : 'Ошибка соединения с yt-dlp';
        setMeta(null);
        setError(msg);
      } finally {
        if (activeRequestId.current === currentId) {
          setAnalyzing(false);
        }
      }
    }, 450);

    return () => {
      clearTimeout(timer);
    };
  }, [url, mode, proxyUrl]);

  return { meta, batchInfo, analyzing, error };
}
