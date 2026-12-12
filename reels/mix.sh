#!/bin/bash
# Mix voiceover + music (music gently ducked under the voice), mux onto the silent render.
# usage: reels/mix.sh reels/r1 voice.mp3 music.mp3 [duration=44]
# Output: stereo 48 kHz AAC 192k, loudness -14 LUFS with true peak <= -1.5 dBTP (two-pass loudnorm).
set -e
D="$1"; VO="$2"; MU="$3"; DUR="${4:-44}"; ID=$(basename "$D")
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY=$(command -v python3 || command -v python)
FO=$("$PY" -c "print(max(0,$DUR-1.7))")
# 1) mix: voice centred in stereo, music -8 dB under it, ducked a further ~6 dB while the voice speaks
ffmpeg -y -loglevel error -i "$VO" -i "$MU" -filter_complex "\
[0:a]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=$DUR,asplit=2[vo][vosc];\
[1:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:$DUR,afade=t=in:d=0.4,afade=t=out:st=$FO:d=1.7,volume=-8dB[mu];\
[mu][vosc]sidechaincompress=threshold=0.05:ratio=3:attack=40:release=450:knee=4[duck];\
[duck][vo]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.89:attack=5:release=60:level=disabled[out]" \
  -map "[out]" -c:a pcm_s24le "$D/premix.wav"
# 2) two-pass loudness normalisation (linear, no pumping), back to 48 kHz
M=$(ffmpeg -hide_banner -i "$D/premix.wav" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
J() { "$PY" -c "import json,sys;print(json.loads(sys.argv[1])['$1'])" "$M"; }
ffmpeg -y -loglevel error -i "$D/premix.wav" -af "loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:\
measured_I=$(J input_i):measured_TP=$(J input_tp):measured_LRA=$(J input_lra):measured_thresh=$(J input_thresh):offset=$(J target_offset),\
aresample=48000" -c:a pcm_s24le "$D/mix.wav"
# 3) mux
ffmpeg -y -loglevel error -i "$D/silent.mp4" -i "$D/mix.wav" -map 0:v -map 1:a -c:v copy \
  -c:a aac -b:a 192k -ar 48000 -ac 2 -shortest -movflags +faststart "$ROOT/public/reels/$ID.mp4"
rm -f "$D/premix.wav"
echo "ok $ROOT/public/reels/$ID.mp4"
