# Pulse DLP

A lightweight cross-platform desktop GUI for [yt-dlp](https://github.com/yt-dlp/yt-dlp), built with React, Tailwind CSS, and Framer Motion — powered by a native C# / WebView2 host on Windows and an Electron host optimized for Linux (Wayland & X11).

![Pulse DLP Preview](preview.png)

## Overview

Most modern desktop wrappers rely solely on bundling a full browser runtime everywhere.

Pulse DLP pairs one shared React frontend with the best host for each OS:
- **Frontend**: React 18, Tailwind CSS, Framer Motion (responsive layout for both floating windows and tiling window managers).
- **Windows Host**: A lightweight C# wrapper compiled against .NET Framework 4.8 and Microsoft Edge WebView2 (`~1.2 MB` single executable, ~12 MB idle RAM).
- **Linux Host**: Cross-platform Electron wrapper with native Wayland/X11 Ozone support (`run-linux.sh`, `build-linux.sh`, and `.desktop` menu integration via `install-desktop.sh`).

## Features

- Mode switching: Single video, playlist, and sanitized `.txt` batch file import (validates `http`/`https` URLs to block CLI flag injection).
- Automatic audio detection: URLs from YouTube Music, SoundCloud, Spotify, or Bandcamp automatically configure audio extraction.
- Presets:
  - Video: 2160p (4K), 1440p (QHD), 1080p60
  - Audio: MP3 (320 kbps), FLAC (lossless), Opus (native stream)
- Multi-fragment accelerated downloading (`--concurrent-fragments`).
- SponsorBlock integration for skipping sponsored segments and intros.
- Thumbnail extraction and direct high-resolution image downloads.
- Windows taskbar progress bar via `ITaskbarList3` and Electron taskbar progress support.
- Frameless window with custom rounded clipping, smooth spring animations, and responsive tiling WM support.
- Multi-language interface: English, Ukrainian, Russian.

## Getting Started

### Windows (Pre-built Binary)
Download the latest portable archive from [Releases](https://github.com/suminonchik/pulse-dlp/releases).
Ensure `yt-dlp.exe` and `ffmpeg.exe` are placed in the same directory as `Pulse-DLP.exe`.

### Linux (Arch / CachyOS)
1. Install runtime dependencies:
   ```bash
   sudo pacman -S yt-dlp ffmpeg electron
   ```
   *(Optional, for development/rebuilding via npm: `sudo pacman -S nodejs npm`)*
2. Launch directly via Electron:
   ```bash
   ./run-linux.sh
   ```
3. Add Pulse DLP to the Linux application menu:
   ```bash
   ./install-desktop.sh
   ```
4. To rebuild the frontend and Electron main/preload without global `npm` (uses system `electron` or `node`):
   ```bash
   ./build-linux.sh
   ```

### Building from Source (Windows Native Host)

#### Prerequisites
- Windows 10 / 11 (x64)
- Node.js 18 or later
- Built-in Windows C# compiler (`csc.exe` in .NET Framework 4.8, preinstalled on Windows 10/11)

#### Steps

1. Clone the repository:
   ```bash
   git clone https://github.com/suminonchik/pulse-dlp.git
   cd pulse-dlp
   ```

2. Install frontend dependencies:
   ```bash
   npm install
   ```

3. Build the frontend and compile the native host:
   ```powershell
   npm run dist
   ```

The output binary `Pulse-DLP.exe` (~1.2 MB) will be generated in the project root and `dist/`.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
