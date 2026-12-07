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
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';

app.setName('pulse-dlp');

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations');
}

let win: BrowserWindow | null = null;
let restoreBounds: Rectangle | null = null;
let currentDownloadProcess: ChildProcess | null = null;
let metadataProcess: ChildProcess | null = null;
const activeTempBatchFiles = new Set<string>();

function cleanupTempFiles(files: Iterable<string>) {
  for (const f of files) {
    activeTempBatchFiles.delete(f);
    try {
      if (f && fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore cleanup errors
    }
  }
}

function setMaximized(w: BrowserWindow, value: boolean) {
  if (process.platform === 'win32') {
    if (value && !restoreBounds) {
      restoreBounds = w.getBounds();
      w.setBounds(screen.getDisplayMatching(restoreBounds).workArea);
    } else if (!value && restoreBounds) {
      w.setBounds(restoreBounds);
      restoreBounds = null;
    }
    w.webContents.send('window:maximized', !!restoreBounds);
    return;
  }

  if (value) {
    if (!w.isMaximized()) w.maximize();
  } else {
    if (w.isMaximized()) w.unmaximize();
  }
  w.webContents.send('window:maximized', w.isMaximized());
}

function isWindowMaximized(w: BrowserWindow): boolean {
  return process.platform === 'win32' ? !!restoreBounds : w.isMaximized();
}

function isExecutableFile(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform !== 'win32') {
      fs.accessSync(filePath, fs.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

interface ResolvedBinary {
  found: boolean;
  path: string;
  dir?: string;
}

function resolveBinary(name: 'yt-dlp' | 'ffmpeg'): ResolvedBinary {
  const isWin = process.platform === 'win32';
  const fileNames = isWin
    ? [`${name}.exe`]
    : name === 'yt-dlp'
      ? ['yt-dlp', 'yt-dlp_linux']
      : ['ffmpeg'];

  const searchDirs: string[] = [];
  if (app.isPackaged) {
    searchDirs.push(process.resourcesPath);
  }
  searchDirs.push(
    process.cwd(),
    app.getAppPath(),
    path.dirname(process.execPath),
  );

  if (!isWin) {
    searchDirs.push(
      path.join(os.homedir(), '.local', 'bin'),
      '/usr/local/bin',
      '/usr/bin',
      '/bin',
    );
  }

  const pathEnv = process.env.PATH || '';
  for (const entry of pathEnv.split(path.delimiter)) {
    if (entry && !searchDirs.includes(entry)) {
      searchDirs.push(entry);
    }
  }

  for (const dir of searchDirs) {
    for (const fileName of fileNames) {
      const candidate = path.join(dir, fileName);
      if (isExecutableFile(candidate)) {
        return { found: true, path: candidate, dir };
      }
    }
  }

  return { found: false, path: isWin ? `${name}.exe` : name };
}

function formatMissingYtDlpMessage(): string {
  if (process.platform === 'linux') {
    return 'yt-dlp не найден. Установите пакет (Arch/CachyOS: sudo pacman -S yt-dlp) или поместите исполняемый файл yt-dlp в папку приложения.';
  }
  return 'yt-dlp.exe не найден рядом с приложением или в PATH.';
}

function getIconPath(): string | undefined {
  const preferred = process.platform === 'win32' ? ['icon.ico', 'icon.png'] : ['icon.png', 'icon.ico'];
  const baseDirs = [
    ...(app.isPackaged ? [process.resourcesPath] : []),
    path.join(process.cwd(), 'build'),
    path.join(app.getAppPath(), 'build'),
    path.join(__dirname, '../build'),
  ];
  for (const file of preferred) {
    for (const dir of baseDirs) {
      const candidate = path.join(dir, file);
      if (fs.existsSync(candidate)) return candidate;
    }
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
    try {
      process.kill(-proc.pid, 'SIGTERM');
    } catch {
      try {
        proc.kill('SIGTERM');
      } catch {
        // already exited
      }
    }
    const pid = proc.pid;
    setTimeout(() => {
      try {
        process.kill(-pid, 0);
        process.kill(-pid, 'SIGKILL');
      } catch {
        // process group already terminated
      }
    }, 1500);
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

const MAX_BATCH_FILE_BYTES = 10 * 1024 * 1024;

function isSafeHttpUrl(rawLine: string): boolean {
  const line = rawLine.trim();
  if (!line || line.startsWith('-')) return false;
  if (/[\s\x00-\x1F\x7F"'`<>]/.test(line)) return false;
  if (!/^https?:\/\//i.test(line)) return false;
  try {
    const parsed = new URL(line);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function extractSafeBatchUrls(filePath: string): { urls: string[]; ignoredCount: number } | null {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size > MAX_BATCH_FILE_BYTES) return null;

  const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = raw.split(/[\r\n]+/);
  const urls: string[] = [];
  let ignoredCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    if (isSafeHttpUrl(line)) {
      urls.push(line);
    } else {
      ignoredCount++;
    }
  }

  return { urls, ignoredCount };
}

function createSanitizedBatchFile(filePath: string): string {
  const parsed = extractSafeBatchUrls(filePath);
  if (!parsed) {
    throw new Error('Не удалось прочитать .txt файл со списком ссылок');
  }
  if (parsed.urls.length === 0) {
    throw new Error('В выбранном .txt файле не найдено безопасных http/https ссылок');
  }
  const tmpPath = path.join(os.tmpdir(), `pulse-dlp-batch-${crypto.randomUUID()}.txt`);
  fs.writeFileSync(tmpPath, parsed.urls.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
  activeTempBatchFiles.add(tmpPath);
  return tmpPath;
}

function inspectBatchFileContent(filePath: string) {
  try {
    const parsed = extractSafeBatchUrls(filePath);
    if (!parsed) return null;
    return {
      path: filePath,
      name: path.basename(filePath),
      count: parsed.urls.length,
      sampleUrls: parsed.urls.slice(0, 4),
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
    minWidth: 480,
    minHeight: 500,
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
    try {
      win?.flashFrame(false);
    } catch {
      // ignore on WMs that don't support flashFrame
    }
  });

  if (process.platform !== 'win32') {
    win.on('maximize', () => win?.webContents.send('window:maximized', true));
    win.on('unmaximize', () => win?.webContents.send('window:maximized', false));
  }

  win.on('closed', () => {
    win = null;
  });
}

/* ── Window controls IPC ─────────────────────────────── */
ipcMain.on('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on('window:maximize', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) setMaximized(w, !isWindowMaximized(w));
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
function getSafeDownloadsDir(): string {
  try {
    const dir = app.getPath('downloads');
    if (dir && fs.existsSync(dir)) return dir;
  } catch {
    // fallback below
  }
  const fallback = path.join(os.homedir(), 'Downloads');
  if (fs.existsSync(fallback)) return fallback;
  return os.homedir();
}

ipcMain.handle('system:get-downloads-dir', () => {
  return getSafeDownloadsDir();
});

ipcMain.handle('system:select-directory', async (_e, currentDir?: string) => {
  if (!win) return null;
  try {
    const res = await dialog.showOpenDialog(win, {
      title: 'Выберите папку для сохранения загрузок',
      defaultPath: currentDir && fs.existsSync(currentDir) ? currentDir : getSafeDownloadsDir(),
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
      defaultPath: getSafeDownloadsDir(),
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
  '--plugin-dirs',
  '--plugin-dir',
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
  '.sh',
  '.appimage',
  '.run',
  '.bin',
  '.desktop',
]);

const FLAGS_WITH_VALUE = new Set([
  '--proxy',
  '-f',
  '--format',
  '--merge-output-format',
  '--audio-format',
  '--audio-quality',
  '--concurrent-fragments',
  '--sponsorblock-remove',
  '-o',
  '--output',
  '--encoding',
  '--ffmpeg-location',
]);

function sanitizeYtDlpArgs(rawArgs: string[]): { safeArgs: string[]; tempFiles: string[] } {
  if (!Array.isArray(rawArgs)) return { safeArgs: [], tempFiles: [] };
  const safeArgs: string[] = [];
  const tempFiles: string[] = [];
  const positionalUrls: string[] = [];

  try {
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

      // Intercept batch-file flags in all forms (--batch-file, -a, --batch-file=..., -a=..., -a<path>)
      let batchFilePath: string | null = null;
      if (lower === '--batch-file' || lower === '-a') {
        batchFilePath = i + 1 < rawArgs.length ? String(rawArgs[++i] || '').trim() : '';
      } else if (lower.startsWith('--batch-file=')) {
        batchFilePath = arg.slice('--batch-file='.length).trim();
      } else if (lower.startsWith('-a=')) {
        batchFilePath = arg.slice('-a='.length).trim();
      } else if (lower.startsWith('-a') && arg.length > 2) {
        batchFilePath = arg.slice(2).trim();
      }

      if (batchFilePath !== null) {
        const sanitizedBatchPath = createSanitizedBatchFile(batchFilePath);
        tempFiles.push(sanitizedBatchPath);
        safeArgs.push('--batch-file', sanitizedBatchPath);
        continue;
      }

      // Keep flag + its value paired intact (e.g. --proxy http://127.0.0.1:8080)
      if (FLAGS_WITH_VALUE.has(lower)) {
        if (i + 1 < rawArgs.length) {
          const val = String(rawArgs[++i] || '').trim();
          if (val) safeArgs.push(arg, val);
        }
        continue;
      }

      // Handle explicit end-of-options '--'
      if (arg === '--') {
        for (let j = i + 1; j < rawArgs.length; j++) {
          const rem = String(rawArgs[j] || '').trim();
          if (isSafeHttpUrl(rem)) {
            positionalUrls.push(rem);
          }
        }
        break;
      }

      // Separate positional URLs so they are always placed after '--'
      if (!arg.startsWith('-')) {
        if (isSafeHttpUrl(arg)) {
          positionalUrls.push(arg);
        }
        continue;
      }

      safeArgs.push(arg);
    }

    if (positionalUrls.length > 0) {
      safeArgs.push('--', ...positionalUrls);
    }

    return { safeArgs, tempFiles };
  } catch (err) {
    cleanupTempFiles(tempFiles);
    throw err;
  }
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

    await shell.openPath(getSafeDownloadsDir());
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
        outputDir && fs.existsSync(outputDir) ? outputDir : getSafeDownloadsDir();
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
    if (!isSafeHttpUrl(cleanUrl)) {
      return { success: false, error: 'Некорректный или небезопасный URL' };
    }
    const ytdlp = resolveBinary('yt-dlp');
    if (!ytdlp.found) {
      return { success: false, error: formatMissingYtDlpMessage() };
    }
    const ffmpeg = resolveBinary('ffmpeg');

    if (metadataProcess) {
      killProcessTree(metadataProcess);
      metadataProcess = null;
    }

    return new Promise((resolve) => {
      const args: string[] = [
        '--encoding',
        'utf-8',
      ];

      if (ffmpeg.found && ffmpeg.dir) {
        args.push('--ffmpeg-location', ffmpeg.dir);
      }

      args.push('--dump-single-json', '--no-warnings');

      if (options?.proxy && options.proxy.trim()) {
        args.push('--proxy', options.proxy.trim());
      }

      if (options?.isPlaylist) {
        args.push('--flat-playlist', '--yes-playlist');
      } else {
        args.push('--no-playlist');
      }

      args.push('--', cleanUrl);

      const proc = spawn(ytdlp.path, args, {
        windowsHide: true,
        detached: process.platform !== 'win32',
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
        const errno = (err as NodeJS.ErrnoException).code;
        if (errno === 'ENOENT') {
          resolve({ success: false, error: formatMissingYtDlpMessage() });
          return;
        }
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

  const ytdlp = resolveBinary('yt-dlp');
  if (!ytdlp.found) {
    return { started: false, error: formatMissingYtDlpMessage() };
  }
  const ffmpeg = resolveBinary('ffmpeg');
  const webContents = e.sender;

  let tempFiles: string[] = [];

  try {
    // Sanitize incoming arguments and materialize safe temporary batch files
    const sanitized = sanitizeYtDlpArgs(args);
    tempFiles = sanitized.tempFiles;

    // Pass --encoding utf-8 so Cyrillic filenames in stdout are never garbled
    const finalArgs = [
      '--encoding',
      'utf-8',
      ...(ffmpeg.found && ffmpeg.dir ? ['--ffmpeg-location', ffmpeg.dir] : []),
      '--newline',
      ...sanitized.safeArgs,
    ];
    const proc = spawn(ytdlp.path, finalArgs, {
      windowsHide: true,
      detached: process.platform !== 'win32',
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
      const text = lineRemainder + chunk.toString('utf8');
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
      stderrBuffer += chunk.toString('utf8');
    });

    proc.on('error', (err) => {
      cleanupTempFiles(tempFiles);
      if (currentDownloadProcess === proc) currentDownloadProcess = null;
      setTaskbarProgress(1, 'error');
      setTimeout(() => setTaskbarProgress(-1, 'none'), 3500);
      const errno = (err as NodeJS.ErrnoException).code;
      webContents.send('ytdlp:completed', {
        success: false,
        error: errno === 'ENOENT' ? formatMissingYtDlpMessage() : `Ошибка запуска yt-dlp: ${err.message}`,
      });
    });

    proc.on('close', (code) => {
      cleanupTempFiles(tempFiles);
      if (currentDownloadProcess === proc) currentDownloadProcess = null;

      if (code === 0) {
        setTaskbarProgress(-1, 'none');
        if (win && !win.isDestroyed() && !win.isFocused()) {
          try {
            win.flashFrame(true);
          } catch {
            // ignore on WMs that don't support flashFrame
          }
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
    cleanupTempFiles(tempFiles);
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
app.on('before-quit', () => {
  if (currentDownloadProcess) {
    killProcessTree(currentDownloadProcess);
    currentDownloadProcess = null;
  }
  if (metadataProcess) {
    killProcessTree(metadataProcess);
    metadataProcess = null;
  }
  cleanupTempFiles([...activeTempBatchFiles]);
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
