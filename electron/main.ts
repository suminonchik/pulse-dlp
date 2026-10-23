import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  screen,
  shell,
  type Rectangle,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';

let win: BrowserWindow | null = null;
let restoreBounds: Rectangle | null = null;
let currentDownloadProcess: ChildProcess | null = null;
let metadataProcess: ChildProcess | null = null;

function setMaximized(w: BrowserWindow, value: boolean) {
  if (value && !restoreBounds) {
    restoreBounds = w.getBounds();
    w.setBounds(screen.getDisplayMatching(restoreBounds).workArea);
  } else if (!value && restoreBounds) {
    w.setBounds(restoreBounds);
    restoreBounds = null;
  }
  w.webContents.send('window:maximized', !!restoreBounds);
}

function getBinariesDir(): string {
  if (app.isPackaged) {
    return process.resourcesPath;
  }
  return process.cwd();
}

function getBinaryPath(binaryName: string): string {
  return path.join(getBinariesDir(), binaryName);
}

function getIconPath(): string | undefined {
  const candidates = [
    path.join(process.cwd(), 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(__dirname, '../build/icon.ico'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function formatDuration(sec?: number | null): string | undefined {
  if (sec == null || isNaN(sec) || sec <= 0) return undefined;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatViewCount(views?: number | null): string | undefined {
  if (views == null || isNaN(views) || views <= 0) return undefined;
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1)}B`;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
  return `${views}`;
}

function formatBytes(bytes?: number | null): string | undefined {
  if (bytes == null || isNaN(bytes) || bytes <= 0) return undefined;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1000) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${Math.round(mb)} MB`;
  return `${mb.toFixed(1)} MB`;
}

function formatMB(mb: number): string {
  if (!isFinite(mb) || mb <= 0) return '0.0 MB';
  if (mb >= 1000) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 100) return `${mb.toFixed(0)} MB`;
  return `${mb.toFixed(1)} MB`;
}

function parseSizeToMB(sizeStr: string): number | null {
  const m = sizeStr.trim().match(/([\d.]+)\s*([A-Za-z]+)/);
  if (!m) return null;
  const val = parseFloat(m[1]);
  if (isNaN(val)) return null;
  const unit = m[2].toLowerCase();
  if (unit.startsWith('b')) return val / (1024 * 1024);
  if (unit.startsWith('k')) return val / 1024;
  if (unit.startsWith('m')) return val;
  if (unit.startsWith('g')) return val * 1024;
  if (unit.startsWith('t')) return val * 1024 * 1024;
  return val;
}

function parseSpeedToMBps(speedStr: string): number | null {
  if (!speedStr || speedStr.toLowerCase().includes('unknown')) return null;
  const clean = speedStr.replace(/\/s$/i, '').trim();
  return parseSizeToMB(clean);
}

function parseEtaToSeconds(etaStr: string): number | null {
  if (!etaStr || etaStr.toLowerCase().includes('unknown')) return null;
  const parts = etaStr.trim().split(':').map(Number);
  if (parts.some((n) => isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function formatSpeedClean(mbps: number): string {
  if (!isFinite(mbps) || mbps <= 0) return '';
  if (mbps < 0.95) {
    return `${Math.max(1, Math.round(mbps * 1024))} KB/s`;
  }
  return `${mbps.toFixed(1)} MB/s`;
}

function killProcessTree(proc: ChildProcess) {
  if (!proc.pid) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
    } catch {
      proc.kill('SIGKILL');
    }
  } else {
    proc.kill('SIGTERM');
  }
}

function setTaskbarProgress(value: number, mode: 'normal' | 'indeterminate' | 'error' | 'none' = 'normal') {
  if (!win || win.isDestroyed()) return;
  try {
    if (mode === 'none' || value < 0) {
      win.setProgressBar(-1);
    } else {
      win.setProgressBar(Math.max(0, Math.min(1, value)), { mode });
    }
  } catch {
    // Ignore taskbar progress errors
  }
}

function inspectBatchFileContent(filePath: string) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const urls = raw
      .split(/[\r\n]+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#') && /^https?:\/\/\S+/i.test(line));
    return {
      path: filePath,
      name: path.basename(filePath),
      count: urls.length,
      sampleUrls: urls.slice(0, 4),
    };
  } catch {
    return null;
  }
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/\s+/g, ' ').trim() || 'cover';
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1020,
    minHeight: 760,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win?.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  win.on('focus', () => {
    win?.flashFrame(false);
  });

  win.on('closed', () => {
    win = null;
  });
}

/* ── Window controls IPC ─────────────────────────────── */
ipcMain.on('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on('window:maximize', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) setMaximized(w, !restoreBounds);
});
ipcMain.on('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());

/* ── Clipboard IPC ───────────────────────────────────── */
ipcMain.handle('clipboard:read-text', () => {
  try {
    return clipboard.readText();
  } catch (err) {
    console.error('Failed to read clipboard:', err);
    return '';
  }
});

/* ── System Paths, Dialogs & Shell IPC ───────────────── */
ipcMain.handle('system:get-downloads-dir', () => {
  return app.getPath('downloads');
});

ipcMain.handle('system:select-directory', async (_e, currentDir?: string) => {
  if (!win) return null;
  try {
    const res = await dialog.showOpenDialog(win, {
      title: 'Выберите папку для сохранения загрузок',
      defaultPath: currentDir && fs.existsSync(currentDir) ? currentDir : app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  } catch (err) {
    console.error('Directory dialog error:', err);
    return null;
  }
});

ipcMain.handle('system:select-batch-file', async () => {
  if (!win) return null;
  try {
    const res = await dialog.showOpenDialog(win, {
      title: 'Выберите .txt файл со списком ссылок',
      defaultPath: app.getPath('downloads'),
      filters: [{ name: 'Текстовые файлы (.txt)', extensions: ['txt'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return inspectBatchFileContent(res.filePaths[0]);
  } catch (err) {
    console.error('Batch file dialog error:', err);
    return null;
  }
});

ipcMain.handle('system:inspect-batch-file', (_e, filePath: string) => {
  return inspectBatchFileContent(filePath);
});

const FORBIDDEN_FLAG_PREFIXES = [
  '--exec',
  '--exec-before-download',
  '--config-locations',
  '--config-location',
  '--load-info-json',
  '--alias',
];

const EXECUTABLE_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.vbs',
  '.vbe',
  '.js',
  '.jse',
  '.wsf',
  '.wsh',
  '.ps1',
  '.psm1',
  '.msi',
  '.msp',
  '.com',
  '.scr',
  '.pif',
  '.hta',
  '.jar',
]);

function sanitizeYtDlpArgs(rawArgs: string[]): string[] {
  if (!Array.isArray(rawArgs)) return [];
  const safe: string[] = [];
  for (let i = 0; i < rawArgs.length; i++) {
    const arg = String(rawArgs[i] || '').trim();
    if (!arg) continue;
    const lower = arg.toLowerCase();

    const isForbidden = FORBIDDEN_FLAG_PREFIXES.some(
      (prefix) => lower === prefix || lower.startsWith(`${prefix}=`),
    );
    if (isForbidden) {
      if (!arg.includes('=')) {
        i++; // skip associated command argument
      }
      continue;
    }
    safe.push(arg);
  }
  return safe;
}

ipcMain.handle('system:open-path', async (_e, targetPath: string, fallbackDir?: string) => {
  try {
    if (targetPath && fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      if (stat.isDirectory()) {
        await shell.openPath(targetPath);
        return true;
      }

      // Security hardening: never execute arbitrary binaries via openPath; show in folder instead
      const ext = path.extname(targetPath).toLowerCase();
      if (EXECUTABLE_EXTENSIONS.has(ext)) {
        shell.showItemInFolder(targetPath);
        return true;
      }

      shell.showItemInFolder(targetPath);
      return true;
    }

    // If targetPath was a file whose name changed or was post-processed, try its parent directory
    if (targetPath) {
      const parentDir = path.dirname(targetPath);
      if (parentDir && parentDir !== '.' && fs.existsSync(parentDir)) {
        await shell.openPath(parentDir);
        return true;
      }
    }

    // Next, try the explicitly configured outputDir
    if (fallbackDir && fs.existsSync(fallbackDir)) {
      await shell.openPath(fallbackDir);
      return true;
    }

    await shell.openPath(app.getPath('downloads'));
    return true;
  } catch (err) {
    console.error('Failed to open path:', err);
    return false;
  }
});

ipcMain.on('system:open-external', (_e, url: string) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    shell.openExternal(url);
  }
});

/* ── Save MaxRes Thumbnail IPC ───────────────────────── */
ipcMain.handle(
  'ytdlp:save-thumbnail',
  async (
    _e,
    payload: { thumbnailUrl: string; title: string; outputDir?: string },
  ): Promise<{ success: boolean; filePath?: string; error?: string }> => {
    try {
      const { thumbnailUrl, title, outputDir } = payload;
      if (!thumbnailUrl) {
        return { success: false, error: 'Ссылка на обложку отсутствует' };
      }

      const dir =
        outputDir && fs.existsSync(outputDir) ? outputDir : app.getPath('downloads');
      const safeTitle = sanitizeFileName(title || 'Thumbnail');

      // Upgrade YouTube thumbnail to maxresdefault if possible
      const urlsToTry: string[] = [];
      const ytMatch = thumbnailUrl.match(/\/vi(?:_webp)?\/([^/]+)\//);
      if (ytMatch && ytMatch[1]) {
        urlsToTry.push(`https://i.ytimg.com/vi/${ytMatch[1]}/maxresdefault.jpg`);
        urlsToTry.push(`https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`);
      }
      if (!urlsToTry.includes(thumbnailUrl)) {
        urlsToTry.push(thumbnailUrl);
      }

      let buffer: Buffer | null = null;
      let ext = 'jpg';

      for (const candidateUrl of urlsToTry) {
        try {
          const resp = await fetch(candidateUrl);
          if (resp.ok) {
            const contentType = resp.headers.get('content-type') || '';
            if (contentType.includes('webp')) ext = 'webp';
            else if (contentType.includes('png')) ext = 'png';
            else ext = 'jpg';
            const arr = await resp.arrayBuffer();
            buffer = Buffer.from(arr);
            break;
          }
        } catch {
          // try next candidate
        }
      }

      if (!buffer) {
        return { success: false, error: 'Не удалось скачать изображение обложки' };
      }

      const outFile = path.join(dir, `${safeTitle} [Cover].${ext}`);
      fs.writeFileSync(outFile, buffer);
      return { success: true, filePath: outFile };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Ошибка сохранения обложки',
      };
    }
  },
);

/* ── Metadata Extraction IPC ─────────────────────────── */
ipcMain.handle(
  'ytdlp:get-metadata',
  async (
    _e,
    url: string,
    options?: { isPlaylist?: boolean; proxy?: string },
  ) => {
    if (!url || typeof url !== 'string' || !url.trim()) {
      return { success: false, error: 'URL пустой' };
    }

    const cleanUrl = url.trim();
    const binary = getBinaryPath('yt-dlp.exe');
    const binariesDir = getBinariesDir();

    if (metadataProcess) {
      killProcessTree(metadataProcess);
      metadataProcess = null;
    }

    return new Promise((resolve) => {
      const args: string[] = [
        '--encoding',
        'utf-8',
        '--ffmpeg-location',
        binariesDir,
        '--dump-single-json',
        '--no-warnings',
      ];

      if (options?.proxy && options.proxy.trim()) {
        args.push('--proxy', options.proxy.trim());
      }

      if (options?.isPlaylist) {
        args.push('--flat-playlist', '--yes-playlist');
      } else {
        args.push('--no-playlist');
      }

      args.push(cleanUrl);

      const proc = spawn(binary, args, {
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      metadataProcess = proc;

      let stdoutData = '';
      let stderrData = '';

      proc.stdout.on('data', (chunk) => {
        stdoutData += chunk.toString('utf8');
      });

      proc.stderr.on('data', (chunk) => {
        stderrData += chunk.toString('utf8');
      });

      proc.on('error', (err) => {
        if (metadataProcess === proc) metadataProcess = null;
        resolve({ success: false, error: `Не удалось запустить yt-dlp: ${err.message}` });
      });

      proc.on('close', (code) => {
        if (metadataProcess === proc) metadataProcess = null;

        if (code !== 0) {
          const errMessage = stderrData.trim() || `yt-dlp завершился с кодом ${code}`;
          resolve({ success: false, error: errMessage });
          return;
        }

        try {
          const json = JSON.parse(stdoutData.trim());
          const isPlaylistObj = json._type === 'playlist' || Array.isArray(json.entries);
          const entries = Array.isArray(json.entries) ? json.entries : [];

          let durationSec: number | undefined =
            typeof json.duration === 'number' ? json.duration : undefined;

          if (!durationSec && entries.length > 0) {
            const totalEntrySec = entries.reduce(
              (acc: number, item: { duration?: number }) =>
                acc + (typeof item?.duration === 'number' ? item.duration : 0),
              0,
            );
            if (totalEntrySec > 0) durationSec = totalEntrySec;
          }

          const viewCount = typeof json.view_count === 'number' ? json.view_count : undefined;
          const filesizeApprox =
            typeof json.filesize_approx === 'number'
              ? json.filesize_approx
              : typeof json.filesize === 'number'
                ? json.filesize
                : undefined;

          let thumbnail = json.thumbnail;
          if (!thumbnail && Array.isArray(json.thumbnails) && json.thumbnails.length > 0) {
            thumbnail = json.thumbnails[json.thumbnails.length - 1].url;
          }
          if (!thumbnail && entries.length > 0) {
            const firstEntry = entries[0];
            if (firstEntry?.thumbnail) {
              thumbnail = firstEntry.thumbnail;
            } else if (Array.isArray(firstEntry?.thumbnails) && firstEntry.thumbnails.length > 0) {
              thumbnail = firstEntry.thumbnails[firstEntry.thumbnails.length - 1].url;
            }
          }

          const playlistCount = isPlaylistObj
            ? typeof json.playlist_count === 'number'
              ? json.playlist_count
              : entries.length
            : undefined;

          const playlistEntries = isPlaylistObj
            ? entries.slice(0, 4).map((item: { title?: string; duration?: number }, idx: number) => ({
                index: idx + 1,
                title: String(item?.title || `Трек #${idx + 1}`),
                durationFormatted: formatDuration(item?.duration),
              }))
            : undefined;

          const isAudioOnly =
            json.vcodec === 'none' ||
            cleanUrl.toLowerCase().includes('music.youtube.com') ||
            cleanUrl.toLowerCase().includes('soundcloud.com') ||
            cleanUrl.toLowerCase().includes('bandcamp.com') ||
            cleanUrl.toLowerCase().includes('spotify.com') ||
            cleanUrl.toLowerCase().includes('mixcloud.com') ||
            cleanUrl.toLowerCase().includes('music.apple.com') ||
            /\.(mp3|flac|wav|ogg|m4a|aac|opus|wma)(\?.*)?$/i.test(cleanUrl);

          const data = {
            id: String(json.id || ''),
            url: cleanUrl,
            title: String(json.title || 'Без названия'),
            uploader: json.uploader ? String(json.uploader) : undefined,
            channel: json.channel ? String(json.channel) : undefined,
            duration: durationSec,
            durationFormatted: formatDuration(durationSec),
            viewCount,
            viewCountFormatted: formatViewCount(viewCount),
            thumbnail: typeof thumbnail === 'string' ? thumbnail : undefined,
            filesizeApprox,
            filesizeApproxFormatted: formatBytes(filesizeApprox),
            isPlaylist: isPlaylistObj,
            playlistCount,
            playlistEntries,
            isAudioOnly,
          };

          resolve({ success: true, data });
        } catch (err: unknown) {
          const parseErr = err instanceof Error ? err.message : 'Неизвестная ошибка парсинга';
          resolve({ success: false, error: `Ошибка парсинга ответа yt-dlp: ${parseErr}` });
        }
      });
    });
  },
);

/* ── Real Download Process IPC ───────────────────────── */
ipcMain.handle('ytdlp:start-download', (e, args: string[]) => {
  if (currentDownloadProcess) {
    killProcessTree(currentDownloadProcess);
    currentDownloadProcess = null;
  }

  const binary = getBinaryPath('yt-dlp.exe');
  const binariesDir = getBinariesDir();
  const webContents = e.sender;

  try {
    // Sanitize incoming arguments against forbidden execution flags
    const safeUserArgs = sanitizeYtDlpArgs(args);

    // Pass --encoding utf-8 so Cyrillic filenames in stdout are never garbled
    const finalArgs = ['--encoding', 'utf-8', '--ffmpeg-location', binariesDir, '--newline', ...safeUserArgs];
    const proc = spawn(binary, finalArgs, {
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });
    currentDownloadProcess = proc;

    setTaskbarProgress(0.03, 'indeterminate');

    let detectedOutputPath: string | null = null;
    let stderrBuffer = '';
    let lineRemainder = '';

    // Playlist item tracking
    let playlistIndex: number | undefined;
    let playlistTotal: number | undefined;

    // Stream & EMA speed/ETA tracking
    let emaSpeedMBps: number | null = null;
    let lastTickTime = Date.now();
    let lastDownloadedMB = 0;
    let streamStageLabel: string | undefined;
    let streamCount = 0;

    // Flexible regex matching all yt-dlp progress formats (including spaces after ~ and Unknown ETA/speed)
    const progressRegex =
      /\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+\s*[A-Za-z]+)(?:\s+at\s+([^\s]+(?:\s*B\/s)?))?(?:\s+ETA\s+(\S+))?/i;
    const itemRegex = /\[download\]\s+Downloading item\s+(\d+)\s+of\s+(\d+)/i;
    const destRegex = /\[(?:download|Merger|ExtractAudio)\]\s+(?:Destination:\s+|Merging formats into\s+")([^"\r\n]+)/;
    const alreadyDownloadedRegex = /\[download\]\s+(.+)\s+has already been downloaded/;

    proc.stdout.on('data', (chunk) => {
      const text = lineRemainder + chunk.toString();
      const lines = text.split(/[\r\n]+/);
      lineRemainder = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        const mItem = trimmed.match(itemRegex);
        if (mItem) {
          playlistIndex = parseInt(mItem[1], 10);
          playlistTotal = parseInt(mItem[2], 10);
          emaSpeedMBps = null;
          lastDownloadedMB = 0;
          streamCount = 0;
          continue;
        }

        const mDest = trimmed.match(destRegex);
        if (mDest && mDest[1]) {
          detectedOutputPath = mDest[1].trim().replace(/^["']|["']$/g, '');
          if (trimmed.startsWith('[download] Destination:')) {
            streamCount += 1;
            emaSpeedMBps = null;
            lastDownloadedMB = 0;
            lastTickTime = Date.now();
            if (streamCount === 1) {
              streamStageLabel = 'Поток 1 (Видео/Осн.)';
            } else if (streamCount >= 2) {
              streamStageLabel = 'Поток 2 (Аудио)';
            }
          } else if (trimmed.startsWith('[Merger]')) {
            streamStageLabel = 'Склейка FFmpeg';
          } else if (trimmed.startsWith('[ExtractAudio]')) {
            streamStageLabel = 'Конвертация аудио';
          }
        }

        const mAlready = trimmed.match(alreadyDownloadedRegex);
        if (mAlready && mAlready[1]) {
          detectedOutputPath = mAlready[1].trim();
        }

        const mProgress = trimmed.match(progressRegex);
        if (mProgress) {
          const percent = Math.max(0, Math.min(100, parseFloat(mProgress[1])));
          const rawTotalStr = mProgress[2].replace(/\s+/g, '');
          const rawSpeedStr = mProgress[3] || '';
          const rawEtaStr = mProgress[4] || '';

          const totalMB = parseSizeToMB(rawTotalStr);
          const now = Date.now();
          const dtSec = Math.max(0.05, (now - lastTickTime) / 1000);

          let downloadedMB: number | null = null;
          let downloadedStr = '';
          let formattedTotalStr = rawTotalStr.replace('iB', 'B');

          if (totalMB !== null && totalMB > 0) {
            downloadedMB = (percent / 100) * totalMB;
            downloadedStr = formatMB(downloadedMB);
            formattedTotalStr = formatMB(totalMB);
          }

          // Parse speed from yt-dlp or calculate from delta MB
          let instantSpeedMBps = parseSpeedToMBps(rawSpeedStr);
          if (
            instantSpeedMBps === null &&
            downloadedMB !== null &&
            downloadedMB > lastDownloadedMB &&
            dtSec > 0.1
          ) {
            instantSpeedMBps = (downloadedMB - lastDownloadedMB) / dtSec;
          }

          if (instantSpeedMBps !== null && instantSpeedMBps > 0) {
            emaSpeedMBps =
              emaSpeedMBps === null
                ? instantSpeedMBps
                : emaSpeedMBps * 0.65 + instantSpeedMBps * 0.35;
          }

          if (downloadedMB !== null) {
            lastDownloadedMB = downloadedMB;
          }
          lastTickTime = now;

          // Compute clean, stable ETA
          const ytdlpEtaSec = parseEtaToSeconds(rawEtaStr);
          let computedEtaSec: number | null = null;

          if (totalMB !== null && downloadedMB !== null && emaSpeedMBps && emaSpeedMBps > 0.01) {
            const remainingMB = Math.max(0, totalMB - downloadedMB);
            computedEtaSec = remainingMB / emaSpeedMBps;
          }

          let finalEtaSec: number | null = null;
          if (ytdlpEtaSec !== null && computedEtaSec !== null) {
            finalEtaSec = ytdlpEtaSec * 0.5 + computedEtaSec * 0.5;
          } else if (ytdlpEtaSec !== null) {
            finalEtaSec = ytdlpEtaSec;
          } else if (computedEtaSec !== null) {
            finalEtaSec = computedEtaSec;
          }

          const cleanSpeed =
            emaSpeedMBps !== null
              ? formatSpeedClean(emaSpeedMBps)
              : rawSpeedStr && !rawSpeedStr.toLowerCase().includes('unknown')
                ? rawSpeedStr.replace('iB/s', 'B/s')
                : '';

          const cleanEta =
            percent >= 99.9
              ? '00:00'
              : finalEtaSec !== null && finalEtaSec >= 0
                ? formatDuration(Math.max(1, Math.round(finalEtaSec))) || '00:01'
                : '';

          // Update Windows taskbar progress bar
          const overallProgress =
            playlistTotal && playlistIndex && playlistTotal > 1
              ? (playlistIndex - 1 + percent / 100) / playlistTotal
              : percent / 100;
          setTaskbarProgress(Math.max(0.02, overallProgress), 'normal');

          webContents.send('ytdlp:progress', {
            percent,
            speed: cleanSpeed,
            eta: cleanEta,
            downloadedStr,
            totalStr: formattedTotalStr,
            playlistIndex,
            playlistTotal,
            streamStage: streamStageLabel,
            rawLine: trimmed,
          });
        }
      }
    });

    proc.stderr.on('data', (chunk) => {
      stderrBuffer += chunk.toString();
    });

    proc.on('error', (err) => {
      if (currentDownloadProcess === proc) currentDownloadProcess = null;
      setTaskbarProgress(1, 'error');
      setTimeout(() => setTaskbarProgress(-1, 'none'), 3500);
      webContents.send('ytdlp:completed', {
        success: false,
        error: `Ошибка запуска yt-dlp: ${err.message}`,
      });
    });

    proc.on('close', (code) => {
      if (currentDownloadProcess === proc) currentDownloadProcess = null;

      if (code === 0) {
        setTaskbarProgress(-1, 'none');
        if (win && !win.isDestroyed() && !win.isFocused()) {
          win.flashFrame(true);
        }
        webContents.send('ytdlp:completed', {
          success: true,
          outputPath: detectedOutputPath || undefined,
        });
      } else {
        setTaskbarProgress(1, 'error');
        setTimeout(() => setTaskbarProgress(-1, 'none'), 3500);
        const errorMsg = stderrBuffer.trim() || `Процесс yt-dlp завершился с кодом ошибки ${code}`;
        webContents.send('ytdlp:completed', {
          success: false,
          error: errorMsg,
        });
      }
    });

    return { started: true };
  } catch (err: unknown) {
    setTaskbarProgress(-1, 'none');
    const errorMsg = err instanceof Error ? err.message : 'Неизвестная ошибка запуска';
    return { started: false, error: errorMsg };
  }
});

ipcMain.handle('ytdlp:cancel-download', () => {
  setTaskbarProgress(-1, 'none');
  if (currentDownloadProcess) {
    killProcessTree(currentDownloadProcess);
    currentDownloadProcess = null;
    return { cancelled: true };
  }
  return { cancelled: false };
});

/* ── App Lifecycle ───────────────────────────────────── */
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
