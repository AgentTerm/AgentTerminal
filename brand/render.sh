#!/bin/sh
# Rebuild every raster file in brand/ from its SVG source.
# Needs rsvg-convert (librsvg) and, for icon.icns, macOS iconutil.
set -eu
cd "$(dirname "$0")"
rsvg-convert -w 1024 -h 1024 app-icon.svg -o app-icon-1024.png
rsvg-convert -w 32 -h 32 favicon-static.svg -o favicon-32.png
rsvg-convert -w 180 -h 180 apple-touch-icon.svg -o apple-touch-icon.png
rsvg-convert -w 1280 -h 640 social-card.svg -o social-card.png
if command -v iconutil >/dev/null 2>&1; then
  set="$(mktemp -d)/icon.iconset"; mkdir "$set"
  for s in 16 32 128 256 512; do
    rsvg-convert -w $s -h $s app-icon.svg -o "$set/icon_${s}x${s}.png"
    rsvg-convert -w $((s*2)) -h $((s*2)) app-icon.svg -o "$set/icon_${s}x${s}@2x.png"
  done
  iconutil -c icns "$set" -o icon.icns
  rm -r "$(dirname "$set")"
fi
