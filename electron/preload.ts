import { contextBridge, ipcRenderer, webUtils } from 'electron';

export interface PlaylistEntryPreview {
  index: number;
  title: string;
  durationFormatted?: string;
}

export interface VideoMetadata {
  id: string;
  url: string;
  title: string;
  uploader?: string;
  channel?: string;
  duration?: number;
  durationFormatted?: string;
  viewCount?: number;
  viewCountFormatted?: string;
  thumbnail?: string;
  filesizeApprox?: number;
  filesizeApproxFormatted?: string;
  isPlaylist?: boolean;
  playlistCount?: number;
  playlistEntries?: PlaylistEntryPreview[];
}

export interface BatchFileInfo {
  path: string;
  name: string;
  count: number;
  sampleUrls: string[];
}

export interface MetadataResult {
  success: boolean;
  data?: VideoMetadata;
  error?: string;
}

export interface DownloadProgress {
  percent: number;
  speed: string;
  eta: string;
  downloadedStr?: string;
  totalStr?: string;
  playlistIndex?: number;
  playlistTotal?: number;
  streamStage?: string;
  rawLine?: string;
}

export interface DownloadCompleteResult {
  success: boolean;
  outputPath?: string;
  error?: string;
}

export interface SaveThumbnailResult {
  success: boolean;
  filePath?: string;
  error?: string;
}

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  onMaximized: (cb: (maximized: boolean) => void) => {
    const listener = (_e: unknown, v: boolean) => cb(v);
    ipcRenderer.on('window:maximized', listener);
    return () => {
      ipcRenderer.removeListener('window:maximized', listener);
    };
  },
  onMaximizeChange: (cb: (maximized: boolean) => void) => {
    const listener = (_e: unknown, v: boolean) => cb(v);
    ipcRenderer.on('window:maximized', listener);
    return () => {
      ipcRenderer.removeListener('window:maximized', listener);
    };
  },

  readClipboard: (): Promise<string> => ipcRenderer.invoke('clipboard:read-text'),
  getDownloadsDir: (): Promise<string> => ipcRenderer.invoke('system:get-downloads-dir'),
  selectDirectory: (currentDir?: string): Promise<string | null> =>
    ipcRenderer.invoke('system:select-directory', currentDir),
  selectBatchFile: (): Promise<BatchFileInfo | null> =>
    ipcRenderer.invoke('system:select-batch-file'),
  inspectBatchFile: (filePath: string): Promise<BatchFileInfo | null> =>
    ipcRenderer.invoke('system:inspect-batch-file', filePath),
  openPath: (targetPath: string, fallbackDir?: string): Promise<boolean> =>
    ipcRenderer.invoke('system:open-path', targetPath, fallbackDir),
  openExternal: (url: string) => ipcRenderer.send('system:open-external', url),

  saveThumbnail: (payload: {
    thumbnailUrl: string;
    title: string;
    outputDir?: string;
  }): Promise<SaveThumbnailResult> => ipcRenderer.invoke('ytdlp:save-thumbnail', payload),

  getMetadata: (
    url: string,
    options?: { isPlaylist?: boolean; proxy?: string },
  ): Promise<MetadataResult> => ipcRenderer.invoke('ytdlp:get-metadata', url, options),

  startDownload: (args: string[]): Promise<{ started: boolean; error?: string }> =>
    ipcRenderer.invoke('ytdlp:start-download', args),

  cancelDownload: (): Promise<{ cancelled: boolean }> =>
    ipcRenderer.invoke('ytdlp:cancel-download'),

  onDownloadProgress: (cb: (progress: DownloadProgress) => void) => {
    const listener = (_e: unknown, data: DownloadProgress) => cb(data);
    ipcRenderer.on('ytdlp:progress', listener);
    return () => {
      ipcRenderer.removeListener('ytdlp:progress', listener);
    };
  },

  onDownloadCompleted: (cb: (result: DownloadCompleteResult) => void) => {
    const listener = (_e: unknown, data: DownloadCompleteResult) => cb(data);
    ipcRenderer.on('ytdlp:completed', listener);
    return () => {
      ipcRenderer.removeListener('ytdlp:completed', listener);
    };
  },
});
