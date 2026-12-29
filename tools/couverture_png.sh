#!/bin/sh
# Fabrique la version PNG (1200 × 675) d'une couverture SVG, pour og:image et le JSON-LD « image ».
# Usage : sh tools/couverture_png.sh <slug> [<slug> …]
# Nécessite Google Chrome ; variable CHROME pour un autre chemin.
set -eu

CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$#" -eq 0 ]; then
  echo "Usage : sh tools/couverture_png.sh <slug> [<slug> …]" >&2
  exit 2
fi
if [ ! -x "$CHROME" ]; then
  echo "Google Chrome introuvable : $CHROME" >&2
  exit 1
fi

for slug in "$@"; do
  case "$slug" in
    *[!a-z0-9-]*|'') echo "Slug invalide : $slug" >&2; exit 2 ;;
  esac
  dir="$ROOT/content/images/$slug"
  if [ ! -f "$dir/couverture.svg" ]; then
    echo "Couverture absente : $dir/couverture.svg" >&2
    exit 1
  fi
  tmp="$(mktemp -d)"
  printf '<!doctype html><style>html,body{margin:0}svg{display:block;width:1200px;height:675px}</style>' > "$tmp/page.html"
  cat "$dir/couverture.svg" >> "$tmp/page.html"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$tmp/profil" \
    --window-size=1200,675 --screenshot="$tmp/couverture.png" "file://$tmp/page.html" >/dev/null 2>&1
  if [ ! -s "$tmp/couverture.png" ]; then
    echo "Échec du rendu : $slug" >&2
    exit 1
  fi
  mv "$tmp/couverture.png" "$dir/couverture.png"
  echo "OK $slug"
done
