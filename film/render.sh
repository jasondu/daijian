#!/usr/bin/env bash
# Run from a checkout. Requires a C++17 compiler with OpenMP, FFmpeg with
# libx264 + libwebp, and ffprobe. No downloads, keys, or input footage.
set -euo pipefail
cd "$(dirname "$0")"
out=../docs/assets
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/motion" "$out/motion"
export OMP_NUM_THREADS="${OMP_NUM_THREADS:-7}"
"${CXX:-g++}" -std=c++17 -O3 -ffast-math -march=native -fopenmp aurum.cpp -o "$tmp/aurum"
# Downsample a single 300-frame periodic camera path. Never encode a duplicate
# end frame. Keyframes on the five stops keep mobile chapter seeking responsive.
"$tmp/aurum" 1440 0 300 300 | ffmpeg -loglevel error -f rawvideo -pix_fmt rgb24 \
  -s 1440x2560 -framerate 30 -i pipe:0 \
  -vf 'scale=1080:1920:flags=lanczos:out_color_matrix=bt709,format=yuv420p' \
  -an -c:v libx264 -threads 4 -preset medium -crf 16 -maxrate 10M -bufsize 14M \
  -g 30 -keyint_min 15 -force_key_frames 'expr:gte(t,n_forced*2)' -movflags +faststart \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 "$tmp/aurum-master.mp4"
# Keep the full-bitrate export separately when requested, and publish a
# smaller H.264 stream with the same pixel dimensions for the phone.
if [[ -n "${MASTER_OUT:-}" ]]; then cp "$tmp/aurum-master.mp4" "$MASTER_OUT"; fi
ffmpeg -loglevel error -i "$tmp/aurum-master.mp4" -an -c:v libx264 -preset slow -threads 8 \
  -crf 19 -g 30 -keyint_min 15 -force_key_frames 'expr:gte(t,n_forced*2)' \
  -maxrate 6M -bufsize 10M -movflags +faststart -colorspace bt709 -color_primaries bt709 \
  -color_trc bt709 "$tmp/aurum.mp4"
movie="$tmp/aurum.mp4"
[[ $(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$movie") == 300 ]]
# Derive every preview from the final encode to match the in-page video.
ffmpeg -loglevel error -i "$movie" -frames:v 1 -q:v 2 "$tmp/cover.jpg"
thumb(){
  ffmpeg -loglevel error -ss "$((2*($1-1)))" -i "$movie" -frames:v 1 \
    -vf "crop=$2,scale=240:276:flags=lanczos" -q:v 2 "$tmp/view-$1.jpg"
}
thumb 1 1000:1150:40:230
thumb 2 720:828:132:340
thumb 3 840:966:210:295
thumb 4 920:1058:80:250
thumb 5 600:690:115:440
ffmpeg -loglevel error -i "$movie" -vf 'fps=12,scale=396:704:flags=lanczos,tile=4x3:nb_frames=12' \
  -c:v libwebp -quality 85 -start_number 0 -fps_mode passthrough "$tmp/motion/%02d.webp"
[[ $(find "$tmp/motion" -name '*.webp' | wc -l) == 10 ]]
cp "$movie" "$tmp"/*.jpg "$out/"
cp "$tmp"/motion/*.webp "$out/motion/"
rm -f "$out"/motion/{10,11,12}.webp
