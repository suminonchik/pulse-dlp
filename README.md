# yt-dlp STUDIO

<div align="center">

![yt-dlp STUDIO Preview](preview.png)

**Ultra-lightweight, expressive desktop GUI for [yt-dlp](https://github.com/yt-dlp/yt-dlp) powered by native C# and Microsoft Edge WebView2.**

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-blue.svg?style=flat-square)]()
[![Size](https://img.shields.io/badge/Binary%20Size-1.2%20MB-success.svg?style=flat-square)]()
[![RAM](https://img.shields.io/badge/RAM%20Usage-~12%20MB-purple.svg?style=flat-square)]()
[![License](https://img.shields.io/badge/License-MIT-gray.svg?style=flat-square)]()

[English](#english) • [Русский](#русский)

</div>

---

## English

### ✨ Overview

**yt-dlp STUDIO** combines the flexibility of modern web design (React 18, Tailwind CSS, Framer Motion) with a native **C# .NET + WebView2** host engine. By ditching Electron, the standalone executable size dropped from **~135 MB down to just 1.2 MB**, and idle RAM consumption dropped to **~12 MB**.

### 🚀 Features

- **Blazing Fast & Ultra-Light**: 1.2 MB standalone `.exe`, starts instantly, consumes almost zero CPU/RAM.
- **Glassmorphism & Spring Physics**: Polished monochrome design, fluid spring transitions, tactile buttons.
- **Single Videos, Audio & Playlists**: Smart mode switching (`Single`, `Playlist`, `Audio Batch`).
- **Music Auto-Detection**: Automatically detects audio-only sources (YouTube Music, SoundCloud, Spotify, Bandcamp) and switches to audio mode with optimal presets.
- **Video & Audio Presets**:
  - Video: `4K (2160p)`, `1440p`, `1080p60`, `720p`, `480p`
  - Audio: `MP3 (320 kbps CBR)`, `FLAC (Lossless)`, `Opus (Native stream)`
- **SponsorBlock**: Auto-skip sponsors, intros, and filler segments in video and audio streams.
- **MaxRes Cover Downloader**: Extract and save YouTube / platform thumbnails in maximum resolution with one click.
- **Taskbar Integration**: Real-time progress bar directly in the Windows taskbar (`ITaskbarList3`).
- **Multi-language**: Built-in support for English, Ukrainian, and Russian.

### 🛠️ Building from Source

#### Prerequisites
- Windows 10 or 11 (64-bit)
- [Node.js](https://nodejs.org/) (v18+)
- Built-in Windows C# compiler (`csc.exe` in .NET Framework 4.8)

#### Build Steps

1. Clone the repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/yt-dlp-studio.git
   cd yt-dlp-studio
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the frontend and compile the native C# executable:
   ```powershell
   npm run dist
   ```
   *The compiled standalone executable `yt-dlp-Studio.exe` (~1.2 MB) will be generated in the root and in `dist/`.*

4. Place [yt-dlp.exe](https://github.com/yt-dlp/yt-dlp/releases) and [ffmpeg.exe](https://ffmpeg.org/download.html) in the same folder as `yt-dlp-Studio.exe`.

---

## Русский

### ✨ О проекте

**yt-dlp STUDIO** — быстрый и стильный графический интерфейс для **yt-dlp** на базе нативного хоста **C# .NET + Microsoft Edge WebView2**. Благодаря отказу от тяжеловесного Electron размер программы сократился со **135 МБ всего до 1.2 МБ**, а потребление оперативной памяти упало до **~12 МБ**.

### 🚀 Возможности

- **Экстремальная легкость**: исполняемый файл весит всего 1.2 МБ и запускается за доли секунды.
- **Стеклянный интерфейс**: матовое стекло (glassmorphism), пружинная анимация на Framer Motion.
- **Умное автоопределение музыки**: при вставке ссылок с YouTube Music, SoundCloud, Bandcamp интерфейс автоматически переключается в режим аудио (MP3/FLAC/Opus).
- **Плейлисты и пакетная загрузка**: парсинг списков воспроизведения и импорт ссылок из `.txt` файлов.
- **SponsorBlock**: автоматический вырез спонсорских вставок и интро.
- **Сохранение обложек**: скачивание обложки в максимальном качестве (MaxRes) прямо из строки ввода.
- **Индикатор в таскбаре**: отображение прогресса загрузки прямо на значке в панели задач Windows.
- **Три языка**: русский, украинский и английский.

### 🛠️ Сборка из исходников

1. Установите зависимости:
   ```bash
   npm install
   ```
2. Соберите нативный `.exe`:
   ```powershell
   npm run dist
   ```
3. Положите рядом с `yt-dlp-Studio.exe` файлы [yt-dlp.exe](https://github.com/yt-dlp/yt-dlp/releases) и [ffmpeg.exe](https://ffmpeg.org/download.html).

---

## 📄 Лицензия

Распространяется под лицензией MIT. Подробнее в файле `LICENSE`.
