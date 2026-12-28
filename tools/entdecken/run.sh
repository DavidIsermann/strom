#!/bin/bash
# Run from the repository root. Never share a browser or its temporary files.
set -eu
case "${1:-}" in
  render|draft) nice -n18 node scripts/assets.mjs check ;;
  review|sample) test -f public/panorama/rider.webp ;;
  *) echo 'Usage: bash tools/entdecken/run.sh render|draft|review|sample' >&2; exit 2 ;;
esac
mkdir -p .cache
OUT=$(mktemp -d "$PWD/.cache/entdecken-$1-XXXXXX")
echo "$OUT"
mkdir "$OUT/tmp"
# Keep Chromium singleton socket paths under the Linux limit even in a deep worktree.
export OUT TMPDIR="/proc/$$/cwd/.cache/${OUT##*/}/tmp" XDG_CACHE_HOME="$OUT/tmp" __GL_SHADER_DISK_CACHE_PATH="$OUT/tmp"
export RAYON_NUM_THREADS=1
python3 tools/rides/gpu_job.py --wait 3600 --seconds 1200 "$OUT/gpu.jsonl" nice -n14 /bin/bash -ec '
  unset DISPLAY
  export CHROME=chrome STROM_VULKAN=1
  node tools/rides/probe.mjs
  case "$1" in
    render) node --experimental-strip-types tools/entdecken/render.mjs ;;
    draft) node --experimental-strip-types tools/entdecken/render.mjs --draft ;;
    review) node tools/entdecken/review.mjs ;;
    sample) node tools/entdecken/review.mjs --sample ;;
  esac
' bash "$1"
