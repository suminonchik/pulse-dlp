/// <reference types="vite/client" />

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
  isAudioOnly?: boolean;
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

export interface ElectronAPI {
  platform?: string;
  getPathForFile?: (file: File) => string;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  onMaximized: (cb: (maximized: boolean) => void) => () => void;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  readClipboard: () => Promise<string>;
  getDownloadsDir: () => Promise<string>;
  selectDirectory: (currentDir?: string) => Promise<string | null>;
  selectBatchFile: () => Promise<BatchFileInfo | null>;
  inspectBatchFile: (filePath: string) => Promise<BatchFileInfo | null>;
  openPath: (targetPath: string, fallbackDir?: string) => Promise<boolean>;
  openExternal: (url: string) => void;
  saveThumbnail: (payload: {
    thumbnailUrl: string;
    title: string;
    outputDir?: string;
  }) => Promise<SaveThumbnailResult>;
  getMetadata: (
    url: string,
    options?: { isPlaylist?: boolean; proxy?: string },
  ) => Promise<MetadataResult>;
  startDownload: (args: string[]) => Promise<{ started: boolean; error?: string }>;
  cancelDownload: () => Promise<{ cancelled: boolean }>;
  onDownloadProgress: (cb: (progress: DownloadProgress) => void) => () => void;
  onDownloadCompleted: (cb: (result: DownloadCompleteResult) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
