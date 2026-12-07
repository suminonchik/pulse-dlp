export type Mode = 'single' | 'playlist' | 'batch';
export type StreamType = 'av' | 'video' | 'audio';
export type PresetId = '2160p' | '1440p' | '1080p60' | 'mp3' | 'flac' | 'opus';
export type Container = 'mp4' | 'mkv' | 'webm';

export interface Preset {
  id: PresetId;
  label: string;
  sub: string;
  badge: string;
  kind: 'video' | 'audio';
  /** Bitrate in Mbps */
  bitrateMbps: number;
  /** MB per minute of media */
  mbPerMin: number;
  height?: number;
  fps?: number;
}

export const PRESETS: Preset[] = [
  {
    id: '2160p',
    label: '2160p',
    sub: '4K Ultra HD',
    badge: '~24 Mbps',
    kind: 'video',
    bitrateMbps: 24,
    mbPerMin: 180,
    height: 2160,
  },
  {
    id: '1440p',
    label: '1440p',
    sub: 'Quad HD',
    badge: '~11 Mbps',
    kind: 'video',
    bitrateMbps: 11,
    mbPerMin: 82.5,
    height: 1440,
  },
  {
    id: '1080p60',
    label: '1080p60',
    sub: 'Full HD · 60 fps',
    badge: '~5 Mbps',
    kind: 'video',
    bitrateMbps: 5,
    mbPerMin: 37.5,
    height: 1080,
    fps: 60,
  },
  {
    id: 'mp3',
    label: 'MP3',
    sub: 'CBR 320 kbps',
    badge: '320k',
    kind: 'audio',
    bitrateMbps: 0.32,
    mbPerMin: 2.4,
  },
  {
    id: 'flac',
    label: 'FLAC',
    sub: 'Lossless',
    badge: '~900k',
    kind: 'audio',
    bitrateMbps: 0.9,
    mbPerMin: 6.75,
  },
  {
    id: 'opus',
    label: 'Opus',
    sub: 'Native stream',
    badge: '160k',
    kind: 'audio',
    bitrateMbps: 0.16,
    mbPerMin: 1.2,
  },
];

export const CONTAINERS: Container[] = ['mp4', 'mkv', 'webm'];

/** Returns true if the URL points to a dedicated music or audio streaming service or audio file. */
export function isAudioOnlyUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const cleaned = rawUrl.trim().toLowerCase();
  if (
    cleaned.includes('music.youtube.com') ||
    cleaned.includes('soundcloud.com') ||
    cleaned.includes('bandcamp.com') ||
    cleaned.includes('mixcloud.com') ||
    cleaned.includes('spotify.com') ||
    cleaned.includes('music.apple.com') ||
    cleaned.includes('deezer.com') ||
    cleaned.includes('tidal.com') ||
    cleaned.includes('audiomack.com')
  ) {
    return true;
  }
  return /\.(mp3|flac|wav|ogg|m4a|aac|opus|wma)(\?.*)?$/i.test(cleaned);
}

export interface DownloadConfig {
  url: string;
  mode: Mode;
  stream: StreamType;
  preset: Preset;
  container: Container;
  outputDir: string;
  sponsorBlock: boolean;
  embedMeta: boolean;
  turboFragments: boolean;
  proxyUrl: string;
}

/**
 * Единый динамический расчёт объёма:
 * Размер (MB) = (длительность_видео_в_секундах * битрейт_выбранного_качества_в_Mbps) / 8
 */
export function calculateEstimateMB(
  durationSec: number | null | undefined,
  preset: Preset,
  stream: StreamType,
): number | null {
  if (!durationSec || isNaN(durationSec) || durationSec <= 0) {
    return null;
  }

  let effectiveBitrateMbps = preset.bitrateMbps;

  if (stream === 'audio' && preset.kind === 'video') {
    effectiveBitrateMbps = 0.32;
  } else if (stream === 'video' && preset.kind === 'video') {
    effectiveBitrateMbps = Math.max(0.5, preset.bitrateMbps - 0.2);
  }

  return (durationSec * effectiveBitrateMbps) / 8;
}

/** Builds argv parameters for yt-dlp. */
export function buildArgs(c: DownloadConfig): string[] {
  const a: string[] = ['--no-warnings'];
  const isAudio = c.stream === 'audio' || c.preset.kind === 'audio';

  if (c.proxyUrl && c.proxyUrl.trim()) {
    a.push('--proxy', c.proxyUrl.trim());
  }

  if (c.turboFragments) {
    a.push('--concurrent-fragments', '8');
  }

  if (isAudio) {
    const fmt = c.preset.kind === 'audio' ? c.preset.id : 'mp3';
    a.push('-f', 'ba/b', '-x', '--audio-format', fmt);
    if (fmt === 'mp3') {
      a.push('--audio-quality', '320K');
    }
  } else {
    if (c.stream === 'video') {
      const h = c.preset.height ?? 1080;
      const fps = c.preset.fps ? `[fps<=${c.preset.fps}]` : '';
      a.push('-f', `bv*[height<=${h}]${fps}/bestvideo`, '--merge-output-format', c.container);
    } else {
      const h = c.preset.height;
      const formatStr =
        h && h < 2160
          ? `bestvideo[height<=${h}]+bestaudio/bestvideo+bestaudio/best`
          : 'bestvideo+bestaudio/best';
      a.push('-f', formatStr, '--merge-output-format', c.container);
    }
  }

  if (c.sponsorBlock) {
    a.push('--sponsorblock-remove', 'sponsor,selfpromo,interaction');
  }

  if (c.embedMeta) {
    a.push('--embed-metadata', '--embed-thumbnail');
  }

  if (c.mode === 'single') a.push('--no-playlist');
  if (c.mode === 'playlist') a.push('--yes-playlist');

  const cleanOutputDir = c.outputDir ? c.outputDir.replace(/[\\/]+$/, '') : '';
  const isWindowsPath =
    (typeof window !== 'undefined' && window.electronAPI?.platform === 'win32') ||
    /^[A-Za-z]:/.test(cleanOutputDir) ||
    cleanOutputDir.includes('\\');
  const sep = isWindowsPath ? '\\' : '/';
  const outTemplate = cleanOutputDir
    ? c.mode === 'playlist'
      ? `${cleanOutputDir}${sep}%(playlist_title)s${sep}%(playlist_index)02d - %(title)s.%(ext)s`
      : `${cleanOutputDir}${sep}%(title)s.%(ext)s`
    : '%(title)s.%(ext)s';
  a.push('-o', outTemplate);

  if (c.mode === 'batch') {
    a.push('--batch-file', c.url || 'urls.txt');
  } else if (c.url) {
    a.push(c.url);
  }

  return a;
}

export function outputExt(c: Pick<DownloadConfig, 'stream' | 'preset' | 'container'>): string {
  if (c.stream === 'audio' || c.preset.kind === 'audio') {
    return c.preset.kind === 'audio' ? c.preset.id : 'mp3';
  }
  return c.container;
}

export const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');

export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Автоматически переключается в GB при превышении 1000 MB */
export function fmtSize(mb: number): string {
  if (!isFinite(mb) || mb <= 0) return '0 MB';
  if (mb >= 1000) {
    const gb = mb / 1024;
    return `${gb.toFixed(2)} GB`;
  }
  if (mb >= 10) {
    return `${Math.round(mb)} MB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export function fmtEta(sec: number): string {
  if (!isFinite(sec) || sec <= 0) return '00:00';
  return `${pad(sec / 60)}:${pad(sec % 60)}`;
}

export function parseTime(t: string): number {
  return t
    .split(':')
    .map(Number)
    .reduce((acc, n) => acc * 60 + (isNaN(n) ? 0 : n), 0);
}
