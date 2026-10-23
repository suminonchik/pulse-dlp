# yt-dlp STUDIO

A lightweight Windows desktop GUI for [yt-dlp](https://github.com/yt-dlp/yt-dlp), built with React and a native C# / WebView2 host instead of Electron.

![yt-dlp STUDIO Preview](preview.png)

## Overview

Most modern desktop wrappers rely on Electron, which bundles an entire Chromium browser and Node.js runtime into the application package (~130-150 MB binary, 200+ MB idle RAM).

yt-dlp STUDIO takes a different approach:
- Frontend: React 18, Tailwind CSS, Framer Motion.
- Host: A lightweight C# wrapper compiled against the system .NET Framework 4.8 and Microsoft Edge WebView2 runtime.
- Web assets and loader libraries are embedded directly into the executable and served in-memory.
- Result: **~1.2 MB single executable**, ~12 MB idle working set, instant startup.

## Features

- Mode switching: Single video, playlist, and batch text file import.
- Automatic audio detection: URLs from YouTube Music, SoundCloud, Spotify, or Bandcamp automatically configure audio extraction.
- Presets:
  - Video: 2160p (4K), 1440p (QHD), 1080p60, 720p, 480p
  - Audio: MP3 (320 kbps), FLAC (lossless), Opus (native stream)
- Multi-fragment accelerated downloading (`--concurrent-fragments`).
- SponsorBlock integration for skipping sponsored segments and intros.
- Thumbnail extraction and direct high-resolution image downloads.
- Windows taskbar progress bar via `ITaskbarList3`.
- Frameless window with custom rounded clipping and smooth dragging.
- Multi-language interface: English, Ukrainian, Russian.

## Getting Started

### Pre-built Binary
Download the latest portable archive from [Releases](https://github.com/YOUR_USERNAME/yt-dlp-studio/releases).
Ensure `yt-dlp.exe` and `ffmpeg.exe` are placed in the same directory as `yt-dlp-Studio.exe`.

### Building from Source

#### Prerequisites
- Windows 10 / 11 (x64)
- Node.js 18 or later
- Built-in Windows C# compiler (`csc.exe` in .NET Framework 4.8, preinstalled on Windows 10/11)

#### Steps

1. Clone the repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/yt-dlp-studio.git
   cd yt-dlp-studio
   ```

2. Install frontend dependencies:
   ```bash
   npm install
   ```

3. Build the frontend and compile the native host:
   ```powershell
   npm run dist
   ```

The output binary `yt-dlp-Studio.exe` (~1.2 MB) will be generated in the project root and `dist/`.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
