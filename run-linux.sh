#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

find_electron() {
  for bin in electron electron44 electron36 electron35 electron34 electron33; do
    if command -v "$bin" >/dev/null 2>&1; then
      command -v "$bin"
      return 0
    fi
  done

  if [[ -x "$SCRIPT_DIR/node_modules/.bin/electron" ]]; then
    echo "$SCRIPT_DIR/node_modules/.bin/electron"
    return 0
  fi

  return 1
}

ELECTRON_BIN="$(find_electron || true)"
if [[ -z "$ELECTRON_BIN" ]]; then
  echo "Ошибка: Electron не найден. На Arch/CachyOS установите: sudo pacman -S electron" >&2
  exit 1
fi

if ! command -v yt-dlp >/dev/null 2>&1 && [[ ! -x "$SCRIPT_DIR/yt-dlp" ]] && [[ ! -x "$HOME/.local/bin/yt-dlp" ]]; then
  echo "Предупреждение: yt-dlp не найден в PATH. Для загрузки видео установите: sudo pacman -S yt-dlp" >&2
fi

if ! command -v ffmpeg >/dev/null 2>&1 && [[ ! -x "$SCRIPT_DIR/ffmpeg" ]]; then
  echo "Предупреждение: ffmpeg не найден в PATH. Для склейки видео установите: sudo pacman -S ffmpeg" >&2
fi

exec "$ELECTRON_BIN" "$SCRIPT_DIR" --ozone-platform-hint=auto "$@"
