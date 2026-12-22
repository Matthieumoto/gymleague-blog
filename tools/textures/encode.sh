#!/bin/bash
# PNG de travail (metaux.py, souples.py) vers les WebP du jeu. Usage : encode.sh <PNG> <assets/textures> surface…
# Normale et orm en « presque sans perte » : le WebP avec perte réduit la chrominance et écrase le relief.
set -euo pipefail
P=$1; D=$2; shift 2
for s in "$@"; do
  mkdir -p "$D/$s"; qc=90; nn=40; no=40
  case $s in
    metal-use) qc=86;; cuir-use) qc=84; no=20;; tapis-entree) qc=84; nn=20; no=20;; drap) qc=88; no=20;; caoutchouc) qc=84; nn=20; no=20;; cuir-noir) qc=95; no=20;; mousse-grip) qc=95; nn=20; no=20;;
  esac
  cwebp -quiet -m 6 -q $qc -sharp_yuv -metadata none "$P/$s/color.png" -o "$D/$s/color.webp"
  cwebp -quiet -m 6 -near_lossless $nn -metadata none "$P/$s/normal.png" -o "$D/$s/normal.webp"
  cwebp -quiet -m 6 -near_lossless $no -metadata none "$P/$s/orm.png" -o "$D/$s/orm.webp"
done
