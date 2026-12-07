#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
APPS_DIR="$DATA_HOME/applications"
ICON_DIR="$DATA_HOME/icons/hicolor/256x256/apps"
DESKTOP_FILE="$APPS_DIR/pulse-dlp.desktop"
ICON_TARGET="$ICON_DIR/pulse-dlp.png"

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -f "$DESKTOP_FILE" "$ICON_TARGET"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
  echo "Pulse DLP удалён из меню приложений."
  exit 0
fi

mkdir -p "$APPS_DIR" "$ICON_DIR"

if [[ -f "$SCRIPT_DIR/build/icon.png" ]]; then
  cp -f "$SCRIPT_DIR/build/icon.png" "$ICON_TARGET"
fi

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Name=Pulse DLP
Comment=Lightweight desktop GUI for yt-dlp
Comment[ru]=Быстрая загрузка видео, плейлистов и аудио через yt-dlp
Comment[uk]=Швидке завантаження відео, плейлистів та аудіо через yt-dlp
Exec="$SCRIPT_DIR/run-linux.sh"
Path=$SCRIPT_DIR
Icon=pulse-dlp
Type=Application
Categories=AudioVideo;Video;
Keywords=yt-dlp;youtube;download;video;audio;
StartupNotify=true
StartupWMClass=pulse-dlp
Terminal=false
EOF

chmod 755 "$DESKTOP_FILE"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1 && [[ -f "$DATA_HOME/icons/hicolor/index.theme" ]]; then
  gtk-update-icon-cache -f -t "$DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi

echo "Установлено: $DESKTOP_FILE"
echo "Иконка: $ICON_TARGET"
