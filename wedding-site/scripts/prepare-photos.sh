#!/bin/sh
# Prepares the chosen originals in src/assets/photos. Next.js serves smaller
# gallery previews from these files and the viewer opens the full JPEG.
set -eu
cd "$(dirname "$0")/.."
SRC=../Photos
OUT=src/assets/photos
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
convert() { # $1 source file, $2 output name
  sips -s format png -Z 2000 "$SRC/$1" --out "$TMP/$2.png" >/dev/null
  sips -s format jpeg -s formatOptions 82 "$TMP/$2.png" --out "$OUT/$2.jpg" >/dev/null
  if sips -g all "$OUT/$2.jpg" | grep -qi gps; then echo "GPS data left in $2" >&2; exit 1; fi
  echo "$OUT/$2.jpg"
}
convert IMG_4884.JPG autumn-selfie
convert IMG_9388.HEIC flower-garden

# The gallery JPEGs are already upright. Retain the colour profile and strip
# other metadata without resizing or requantizing the original image.
for number in 1 2 3 4 5 6 7; do
  name="together-$number.jpg"
  jpegtran -strict -copy icc -optimize -progressive -outfile "$TMP/$name" "$SRC/gallery/$name"
  mv "$TMP/$name" "$OUT/$name"
  echo "$OUT/$name"
done
