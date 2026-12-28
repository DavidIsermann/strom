#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node > /dev/null || ! command -v npm > /dev/null; then
  echo "Strom benötigt Node.js ab 22.12 und npm."
  exit 1
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci --no-fund --no-audit
fi
exec node scripts/start.mjs
