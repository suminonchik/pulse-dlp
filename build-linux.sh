#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

run_node() {
  if command -v node >/dev/null 2>&1; then
    node "$@"
    return
  fi

  for bin in electron electron44 electron36 electron35 electron34 electron33; do
    if command -v "$bin" >/dev/null 2>&1; then
      ELECTRON_RUN_AS_NODE=1 "$bin" "$@"
      return
    fi
  done

  echo "Ошибка: не найден ни node, ни electron для сборки." >&2
  exit 1
}

echo "[1/3] Typecheck renderer..."
run_node node_modules/typescript/bin/tsc --noEmit

echo "[2/3] Build Vite bundle..."
run_node node_modules/vite/bin/vite.js build

echo "[3/3] Build Electron main/preload..."
run_node node_modules/typescript/bin/tsc -p tsconfig.electron.json

echo "Сборка завершена успешно."
